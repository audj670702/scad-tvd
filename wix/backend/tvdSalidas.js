// TV DIGITAL · Panel multicanal
// backend/tvdSalidas.js
// Versión 1.0.0 · Salidas Facebook / YouTube (retransmisión RTMPS)
//
// Mismo esquema que QRO TV (dos salidas fijas: facebook y youtube, ffmpeg -c copy en el VPS),
// con estos cambios:
// - Cada salida elige el canal de origen (CH 01, CH 02…).
// - El VPS consulta al panel (no hay API expuesta en el VPS); se autentica con la clave de canal.
// - Modos de término: MANUAL, TIEMPO (duración u hora fija) o CONTENIDO (al terminar una fila).
// - Tope de seguridad por salida (Facebook 3 h 55 por omisión).
// - Estado real reportado por el VPS (TRANSMITIENDO, CONECTANDO, RECONECTANDO, ERROR, DETENIDA).
//
// Colección: TVD_Salidas (un registro por destino). Escribe sólo en TVD_Salidas.

import wixData from 'wix-data';
import { COL, OPC, texto, normalizarCodigo, fechaValida, calcularLineaDeTiempo } from 'backend/tvdNucleo';

export const DESTINOS = {
  facebook: { nombre: 'Facebook', topeSeg: 3 * 3600 + 55 * 60 },
  youtube: { nombre: 'YouTube', topeSeg: 0 }
};
export const MODOS = ['MANUAL', 'TIEMPO', 'CONTENIDO'];

export function normalizarDestino(valor) {
  const d = texto(valor, 20).toLowerCase();
  if (!DESTINOS[d]) throw new Error('DESTINO_INVALIDO');
  return d;
}

export function enmascarar(clave = '') {
  const c = String(clave || '');
  if (!c) return '';
  return c.length <= 6 ? '••••' : `${c.slice(0, 3)}••••••${c.slice(-3)}`;
}

/** Ruta RTMP local del canal en el VPS, derivada de su URL HLS (…/cfcx/canal/index.m3u8 → cfcx/canal). */
export function rutaRtmpDeCanal(canal) {
  const m = String(canal?.rutaHls || '').match(/https?:\/\/[^/]+\/(.+?)\/index\.m3u8/i);
  return m ? m[1] : '';
}

export async function obtenerSalida(destino) {
  const r = await wixData.query(COL.SALIDAS).eq('destino', destino).limit(1).find(OPC);
  return r.items[0] || null;
}

export async function guardarRegistro(destino, cambios) {
  const actual = await obtenerSalida(destino);
  const registro = { ...(actual || {}), destino, ...cambios, actualizado: new Date() };
  return actual ? wixData.update(COL.SALIDAS, registro, OPC) : wixData.insert(COL.SALIDAS, registro, OPC);
}

/** Resumen para el panel (nunca expone la clave completa). */
export function resumenSalida(destino, s) {
  const base = DESTINOS[destino];
  return {
    destino,
    nombre: base.nombre,
    canalId: s?.canalId || 'CH01',
    rtmpsUrl: s?.rtmpsUrl || '',
    claveConfigurada: !!s?.secretoClave,
    claveEnmascarada: enmascarar(s?.secretoClave),
    topeSeg: s && s.topeSeg != null ? Number(s.topeSeg) || 0 : base.topeSeg,
    activa: s?.activa === true,
    modo: s?.modo || 'MANUAL',
    terminoEn: s?.terminoEn || null,
    filaId: s?.filaId || '',
    filaTitulo: s?.filaTitulo || '',
    filaVista: s?.filaVista === true,
    iniciadaEn: s?.iniciadaEn || null,
    motivoFin: s?.motivoFin || '',
    finalizadaEn: s?.finalizadaEn || null,
    estadoVps: s?.estadoVps || '',
    errorVps: s?.errorVps || '',
    desdeVps: s?.desdeVps || null,
    reportadoVps: s?.reportadoVps || null
  };
}

// ---------------------------------------------------------------- términos

/**
 * Revisa si una salida activa ya cumplió su condición de término. Si es así, la marca
 * inactiva con su motivo. Devuelve el registro (actualizado o igual).
 */
export async function evaluarTermino(s, ahora = new Date()) {
  if (!s || s.activa !== true) return s;
  const inicio = fechaValida(s.iniciadaEn) || ahora;
  let motivo = '';
  let cambios = {};

  const tope = Number(s.topeSeg) || 0;
  if (tope > 0 && (ahora - inicio) / 1000 >= tope) motivo = 'TOPE';

  if (!motivo && s.modo === 'TIEMPO') {
    const fin = fechaValida(s.terminoEn);
    if (fin && ahora >= fin) motivo = 'TIEMPO';
  }

  if (!motivo && s.modo === 'CONTENIDO' && s.filaId) {
    const lt = await calcularLineaDeTiempo(s.canalId, ahora);
    const enAire = lt.alAire?.filaId || '';
    if (enAire === s.filaId) {
      if (s.filaVista !== true) cambios = { filaVista: true };
    } else if (s.filaVista === true) {
      motivo = 'CONTENIDO';
    } else if (!lt.filas.some((f) => f._id === s.filaId && f.activa)) {
      motivo = 'CONTENIDO'; // la fila ya no existe o se desactivó
    }
  }

  if (motivo) cambios = { ...cambios, activa: false, motivoFin: motivo, finalizadaEn: ahora };
  if (!Object.keys(cambios).length) return s;
  return wixData.update(COL.SALIDAS, { ...s, ...cambios, actualizado: ahora }, OPC);
}

// ---------------------------------------------------------------- VPS

async function canalesPorToken(token) {
  const t = texto(token, 200);
  if (!t) return [];
  const r = await wixData.query(COL.CANALES).eq('tokenVps', t).limit(10).find(OPC);
  return r.items;
}

/** Lo que el VPS debe retransmitir ahora (incluye la clave: sólo con token válido). */
export async function salidasParaVps(token) {
  if (!(await canalesPorToken(token)).length) return { ok: false, codigo: 'NO_AUTORIZADO', salidas: [] };
  const canales = await wixData.query(COL.CANALES).eq('tipo', 'VPS').limit(50).find(OPC);
  const ahora = new Date();
  const salidas = [];
  for (const destino of Object.keys(DESTINOS)) {
    let s = await obtenerSalida(destino);
    if (!s) continue;
    s = await evaluarTermino(s, ahora);
    const canal = canales.items.find((c) => c.codigo === s.canalId);
    const listo = s.activa === true && s.rtmpsUrl && s.secretoClave && canal && rutaRtmpDeCanal(canal);
    salidas.push({
      destino,
      activa: !!listo,
      canalId: s.canalId || '',
      ruta: canal ? rutaRtmpDeCanal(canal) : '',
      url: listo ? s.rtmpsUrl : '',
      clave: listo ? s.secretoClave : '',
      sesion: listo ? new Date(s.iniciadaEn || ahora).toISOString() : ''
    });
  }
  return { ok: true, ahora, salidas };
}

/** El VPS reporta el estado de una salida. */
export async function registrarEstadoVps(token, datos = {}) {
  if (!(await canalesPorToken(token)).length) return { ok: false, codigo: 'NO_AUTORIZADO' };
  const destino = normalizarDestino(datos.destino);
  const s = await obtenerSalida(destino);
  if (!s) return { ok: false, codigo: 'SALIDA_NO_CONFIGURADA' };
  const estado = texto(datos.estado, 20).toUpperCase();
  await wixData.update(COL.SALIDAS, {
    ...s,
    estadoVps: estado,
    errorVps: texto(datos.error, 300),
    desdeVps: fechaValida(datos.desde) || new Date(),
    reportadoVps: new Date()
  }, OPC);
  return { ok: true };
}

export { normalizarCodigo };