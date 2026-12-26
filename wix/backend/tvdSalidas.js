// TV DIGITAL · Panel multicanal
// backend/tvdSalidas.js
// Versión 1.1.1 · piloto protocolo EO v2 · Salidas Facebook / YouTube (retransmisión RTMPS)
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
import { Buffer } from 'buffer';
import { getSecret } from 'wix-secrets-backend';
import { orders } from 'wix-pricing-plans.v2';
import { elevate } from 'wix-auth';
import { createHash, randomUUID, timingSafeEqual } from 'crypto';
import { tvdVigenciaEO, tvdCanalComercialDisponible } from 'backend/tvdComercial';
import { COL, OPC, texto, normalizarCodigo, fechaValida, calcularLineaDeTiempo } from 'backend/tvdNucleo';

export const DESTINOS = {
  facebook: { nombre: 'Facebook', topeSeg: 3 * 3600 + 55 * 60 },
  youtube: { nombre: 'YouTube', topeSeg: 0 }
};
export const MODOS = ['MANUAL', 'TIEMPO', 'CONTENIDO'];

export function normalizarDestino(valor) {
  const d = texto(valor, 20).toLowerCase();
  if (!Object.prototype.hasOwnProperty.call(DESTINOS, d)) throw new Error('DESTINO_INVALIDO');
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
  const r = await wixData.query(COL.SALIDAS).eq('destino', destino).isEmpty('eoId').limit(1).find(OPC);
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
  if (await motorV2Autorizado(token)) return salidasParaVpsEO();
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
  if (await motorV2Autorizado(token)) return registrarEstadoVpsEO(datos);
  if (datos?.protocolo === 2) return { ok: false, codigo: 'NO_AUTORIZADO' };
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
// ---------------------------------------------------------------- TVD Salida RTMPS · EO · protocolo 2
// Conserva los métodos históricos arriba. El motor v1 solo puede ver filas sin eoId.
// La apertura general requiere validar una transmisión real. Piloto sólo CH02 de Foro CX.
export const RTMPS_MOTOR_VALIDADO = false;
const RTMPS_PILOTO_EO = '3381d2ee-1d81-4916-9a49-f99fef6fa41d';
const RTMPS_PILOTO_CANAL = 'CH02';
export function rtmpsMotorHabilitado(eo, codigo) {
  return RTMPS_MOTOR_VALIDADO || !!(RTMPS_PILOTO_EO && eo?._id === RTMPS_PILOTO_EO &&
    eo.app === 'TVD' && eo.activo === true && (codigo === undefined || codigo === RTMPS_PILOTO_CANAL));
}
export const RTMPS_PLAN = '7c0946c4-9d61-4668-9058-2c195a1c556d';
const SUS = 'TVD_RtmpsSuscripciones', EO = 'SCaD_EO';
const READ = { ...OPC, suppressAuth: true, consistentRead: true };
const WRITE = { suppressAuth: true };
const CFG = 'EO_CFG', CTRL = 'EO_CTRL', EST = 'EO_EST';
const LEASE = 20, COMERCIAL_MS = 15000;
const listOrders = elevate(orders.managementListOrders);
const comerciales = new Map();
let motorSecretoCache={valor:null,expira:0};
const fallar = codigo => { throw new Error(codigo); };
const ms = x => { const t = new Date(x).getTime(); return Number.isFinite(t) ? t : 0; };
function idHash(prefijo, ...partes) {
  return prefijo + createHash('sha256').update(JSON.stringify(partes)).digest('hex').slice(0, 32);
}
async function listar(q) {
  let p = await q.limit(100).find(READ), items = [...p.items];
  while (p.hasNext()) { p = await p.next(); items.push(...p.items); }
  return items;
}
async function uno(col, id) {
  const r = await wixData.query(col).eq('_id', id).limit(2).find(READ);
  if (r.items.length > 1) fallar('REGISTRO_DUPLICADO');
  return r.items[0] || null;
}
export function rtmpsActiva(o) {
  const ahora = Date.now();
  return o?.planId === RTMPS_PLAN && o.status === 'ACTIVE' &&
    (!o.startDate || ms(o.startDate) <= ahora && ms(o.startDate) > 0) &&
    (!o.endDate || ms(o.endDate) > ahora);
}
export async function rtmpsOrdenes(memberId) {
  const out = [];
  for (let offset = 0; offset < 10000; offset += 50) {
    const r = await listOrders(/** @type {any} */ ({ buyerIds:[memberId],planIds:[RTMPS_PLAN],fieldSet:'FULL',limit:50,offset }));
    if (!Array.isArray(r?.orders)) fallar('SUSCRIPCION_RTMPS_NO_VERIFICADA');
    out.push(...r.orders.filter(o => o.buyer?.memberId === memberId && o.planId === RTMPS_PLAN));
    if (r.orders.length < 50) return out;
  }
  fallar('CONSULTA_RTMPS_INCOMPLETA');
}
export async function rtmpsAccesoEO(eoId) {
  const enlaces = await listar(wixData.query(SUS).eq('eoId', eoId).eq('planId', RTMPS_PLAN));
  for (const miembro of [...new Set(enlaces.map(x => x.buyerMemberId).filter(Boolean))]) {
    for (const o of await rtmpsOrdenes(miembro)) {
      if (rtmpsActiva(o) && enlaces.some(e => e._id === (o._id || o.id) && e.buyerMemberId === miembro))
        return { habilitado:true, contratado:true, estado:o.autoRenewCanceled?'Cancelación al finalizar vigencia':'Vigente', hasta:o.endDate||null };
    }
  }
  return { habilitado:false, contratado:enlaces.length>0, estado:enlaces.length?'Sin vigencia':'Sin contratar', hasta:null };
}
// Solo se usan rutas locales del servidor de señal confirmado. Nunca una URL virtual.
export function rutaRtmpEO(canal) {
  try {
    const u = new URL(canal?.rutaHls || '');
    if (u.protocol !== 'https:' || u.hostname !== 'tvdigital.scad.mx' ||
        u.port || u.username || u.password || u.search || u.hash) return '';
    const m = u.pathname.match(/^\/([A-Za-z0-9_.\/-]+)\/index\.m3u8$/);
    if (!m || m[1].split('/').some(p => !p || p === '.' || p === '..')) return '';
    return m[1];
  } catch (_) { return ''; }
}
export async function rtmpsCanalElegible(canal, contexto) {
  return !!(typeof contexto === 'string' && contexto.trim() && canal?._id && /^CH\d{2,}$/.test(canal.codigo) && canal.codigo !== 'CH00' &&
    canal.tipo === 'VPS' && canal.activo !== false && canal.enteOperador === contexto &&
    rutaRtmpEO(canal) && (!canal.tvdContratoCanal || await tvdCanalComercialDisponible(canal)));
}
export function validarUrlEO(destino, valor) {
  const regla = {facebook: ['live-api-s.facebook.com','/rtmp'], youtube:['a.rtmps.youtube.com','b.rtmps.youtube.com','/live2']}[normalizarDestino(destino)];
  try {
    const u = new URL(String(valor || '').trim());
    const ruta = u.pathname.replace(/\/$/, '');
    if (u.protocol !== 'rtmps:' || (u.port && u.port !== '443') || u.username || u.password ||
        u.search || u.hash || ruta !== regla[regla.length-1] || !regla.slice(0,-1).includes(u.hostname)) fallar('RTMPS_URL_INVALIDA');
    return 'rtmps://' + u.hostname + ':443' + ruta;
  } catch (_) { fallar('RTMPS_URL_INVALIDA'); }
}
function validarClaveEO(v) {
  if (typeof v !== 'string' || v.length > 1500 || !/^[A-Za-z0-9._~%-]+(?:\?[A-Za-z0-9._~%&=+-]+)?$/.test(v)) fallar('RTMPS_KEY_INVALIDA');
  return v;
}
function cfgId(eoId, canal, destino) { return idHash('rtmps-', eoId, canal._id, normalizarDestino(destino)); }
function auxId(tipo, s) { return idHash(tipo === CTRL ? 'rtmps-c-' : 'rtmps-e-', s._id, s.sesionId); }
function contextoRegistro(s, tipo, id) {
  return {_id:id, tipoRegistro:tipo, eoId:s.eoId, canalRegistroId:s.canalRegistroId, canalId:s.canalId, destino:s.destino, sesionId:s.sesionId};
}
async function cfgEO(eoId, canal, destino) {
  const s = await uno(COL.SALIDAS, cfgId(eoId, canal, destino));
  if (s && (s.tipoRegistro !== CFG || s.eoId !== eoId || s.canalRegistroId !== canal._id || s.canalId !== canal.codigo || s.destino !== normalizarDestino(destino))) fallar('SALIDA_NO_AUTORIZADA');
  return s;
}
async function aux(tipo, s) {
  if (!s?.sesionId) return null;
  const r = await uno(COL.SALIDAS, auxId(tipo,s));
  if (r && (r.tipoRegistro !== tipo || r.eoId !== s.eoId || r.canalRegistroId !== s.canalRegistroId || r.sesionId !== s.sesionId)) fallar('SALIDA_NO_AUTORIZADA');
  return r;
}
async function marcarControl(s, cambios) {
  const r = await aux(CTRL, s);
  if (r?.motivoFin) return r;
  const nuevo = { ...r, ...contextoRegistro(s,CTRL,auxId(CTRL,s)), ...cambios, actualizado:new Date() };
  return wixData.save(COL.SALIDAS,nuevo,WRITE);
}
async function terminoEO(s, control, ahora = new Date()) {
  if (!s?.activa || !s.sesionId || control?.motivoFin) return;
  let motivo = '', vista = control?.filaVista === true;
  const tope = Number(s.topeSeg) || 0;
  if (tope > 0 && ms(s.iniciadaEn) + tope*1000 <= +ahora) motivo = 'TOPE';
  if (!motivo && s.modo === 'TIEMPO' && ms(s.terminoEn) <= +ahora) motivo = 'TIEMPO';
  if (!motivo && s.modo === 'CONTENIDO') {
    const lt = await calcularLineaDeTiempo(s.canalId, ahora);
    if (lt.alAire?.filaId === s.filaId) vista = true;
    else if (vista || !lt.filas.some(f => f._id === s.filaId && f.activa)) motivo = 'CONTENIDO';
  }
  if (motivo || vista !== (control?.filaVista === true))
    await marcarControl(s,{filaVista:vista,...(motivo?{motivoFin:motivo,finalizadaEn:ahora}:{})});
}
async function resumenEO(canal, destino, s) {
  const control = await aux(CTRL,s), estado = await aux(EST,s);
  const activa = s?.activa === true && !control?.motivoFin;
  const reciente = estado?.reportadoVps && Date.now()-ms(estado.reportadoVps)<=45000;
  return {...resumenSalida(destino,s), canalId:canal.codigo, activa,
    claveEnmascarada:s?.secretoClave?'••••••••':'', motivoFin:control?.motivoFin||s?.motivoFin||'',
    finalizadaEn:control?.finalizadaEn||s?.finalizadaEn||null,
    estadoVps:reciente?estado.estadoVps:activa?'SIN_REPORTE':estado?.estadoVps||'DETENIDA',
    errorVps:reciente?estado.errorVps||'':'',desdeVps:estado?.desdeVps||null,
    reportadoVps:estado?.reportadoVps||null, sesionId:s?.sesionId||''};
}
async function exigirCanalEO(eoId, canal) {
  const eo = await uno(EO,eoId), actual=canal?._id?await uno(COL.CANALES,canal._id):null;
  if (!eo || eo.app!=='TVD'||eo.activo!==true||actual?.codigo!==canal?.codigo||
      !await rtmpsCanalElegible(actual,eo.codigoContexto)) fallar('CANAL_NO_AUTORIZADO');
  if (!rtmpsMotorHabilitado(eo,actual.codigo)) fallar('MOTOR_RTMPS_NO_VALIDADO');
  return actual;
}
export async function listarSalidasEO(eoId, canal) {
  canal=await exigirCanalEO(eoId,canal);
  return {canalId:canal.codigo, salidas:await Promise.all(Object.keys(DESTINOS).map(async d=>resumenEO(canal,d,await cfgEO(eoId,canal,d))))};
}
export async function operarSalidaEO(eoId, canal, metodo, datos) {
  canal=await exigirCanalEO(eoId,canal);
  const d = normalizarDestino(datos?.destino);
  const s = await cfgEO(eoId,canal,d), ctrl = await aux(CTRL,s);
  const activa = s?.activa===true&&!ctrl?.motivoFin;
  if (datos.sesionId !== (s?.sesionId || '')) fallar('SALIDA_CAMBIO_ACTUALIZA');
  if (metodo === 'rtmpsGuardar') {
    if (activa) fallar('SALIDA_ACTIVA');
    const url = validarUrlEO(d,datos.rtmpsUrl);
    const clave = datos.clave ? validarClaveEO(datos.clave) : s?.secretoClave;
    if (!clave) fallar('RTMPS_KEY_REQUERIDA');
    const base = DESTINOS[d].topeSeg;
    // El tope histórico Facebook no puede eliminarse/elevarse en la gestión EO.
    const tope = datos.topeSeg == null || datos.topeSeg === '' ? base : Number(datos.topeSeg);
    if (!Number.isSafeInteger(tope)||tope<0||tope>604800||(base>0&&(tope<1||tope>base))) fallar('TOPE_INVALIDO');
    const registro = {...s,_id:cfgId(eoId,canal,d),tipoRegistro:CFG,eoId,canalRegistroId:canal._id,canalId:canal.codigo,destino:d,
      rtmpsUrl:url,secretoClave:clave,topeSeg:tope,activa:false,actualizado:new Date()};
    await wixData.save(COL.SALIDAS,registro,WRITE);
  } else if (metodo === 'rtmpsIniciar') {
    if (!s?.rtmpsUrl || !s?.secretoClave) fallar('SALIDA_NO_CONFIGURADA');
    if (activa) fallar('SALIDA_ACTIVA');
    validarUrlEO(d,s.rtmpsUrl); validarClaveEO(s.secretoClave);
    const modo = String(datos.modo||'').toUpperCase();
    if (!MODOS.includes(modo)) fallar('MODO_INVALIDO');
    const ahora = new Date(), cambios = {activa:true,modo,sesionId:randomUUID(),iniciadaEn:ahora,terminoEn:null,filaId:'',filaTitulo:'',
      motivoFin:'',finalizadaEn:null,actualizado:ahora};
    if (modo === 'TIEMPO') {
      const dur = Number(datos.duracionSeg);
      if (Number.isSafeInteger(dur) && dur>0 && dur<=604800) cambios.terminoEn=new Date(+ahora+dur*1000);
      else if (datos.horaFin && ms(datos.horaFin)>+ahora && ms(datos.horaFin)<=+ahora+604800000) cambios.terminoEn=new Date(datos.horaFin);
      else fallar('TERMINO_INVALIDO');
    }
    if (modo === 'CONTENIDO') {
      const id = texto(datos.filaId,80), fila = id && await uno(COL.PARRILLA,id);
      if (!fila || fila.canalId !== canal.codigo || fila.activa===false || fila.publicado===false) fallar('FILA_NO_ENCONTRADA');
      const lt = await calcularLineaDeTiempo(canal.codigo,ahora);
      if (!lt.filas.some(x=>x._id===id&&x.activa)) fallar('FILA_INACTIVA');
      cambios.filaId=id; cambios.filaTitulo=texto(fila.titulo,180);
    }
    await wixData.update(COL.SALIDAS,{...s,...cambios},WRITE);
  } else if (metodo === 'rtmpsDetener') {
    if (!s) fallar('SALIDA_NO_CONFIGURADA');
    // Impide que una solicitud de detención antigua cancele una sesión nueva.
    if (datos.sesionId !== s.sesionId) fallar('SALIDA_CAMBIO_ACTUALIZA');
    if (activa) await wixData.update(COL.SALIDAS,{...s,activa:false,motivoFin:'MANUAL',finalizadaEn:new Date(),actualizado:new Date()},WRITE);
  } else fallar('METODO_RTMPS_NO_PERMITIDO');
  return listarSalidasEO(eoId,canal);
}
async function motorV2Autorizado(token) {
  if (typeof token !== 'string' || token.length < 32 || token.length > 200) return false;
  try {
    if(motorSecretoCache.expira<=Date.now()){
      let valor=null;try{valor=await getSecret('TVD_RTMPS_MOTOR_TOKEN');}catch(_){}
      motorSecretoCache={valor,expira:Date.now()+30000};
    }
    const secreto = motorSecretoCache.valor;
    if (typeof secreto !== 'string' || secreto.length < 32) return false;
    const a = Buffer.from(token), b = Buffer.from(secreto);
    return a.length === b.length && timingSafeEqual(a,b);
  } catch (_) { return false; }
}
async function accesoMotor(eo) {
  const ahora = Date.now(), cache = comerciales.get(eo._id);
  if (cache && cache.expira > ahora) return cache.valor;
  const vigente = await tvdVigenciaEO(eo,{forzar:true});
  const a = vigente ? await rtmpsAccesoEO(eo._id) : {habilitado:false,hasta:null};
  const valor = {habilitado:vigente===true&&a.habilitado===true,hasta:a.hasta||null};
  const expira=Math.min(ahora+COMERCIAL_MS, valor.hasta?ms(valor.hasta):Infinity);
  comerciales.set(eo._id,{expira,valor});
  for (const [id,r] of comerciales) if (r.expira<=ahora) comerciales.delete(id);
  return valor;
}
async function salidasParaVpsEO() {
  if (!RTMPS_MOTOR_VALIDADO && !RTMPS_PILOTO_EO) return {ok:true,protocolo:2,habilitado:false,leaseSeg:LEASE,salidas:[]};
  let consulta = wixData.query(COL.SALIDAS).eq('tipoRegistro',CFG);
  if (!RTMPS_MOTOR_VALIDADO) consulta = consulta.eq('eoId',RTMPS_PILOTO_EO).eq('canalId',RTMPS_PILOTO_CANAL);
  const registros = await listar(consulta);
  const salidas = [], ahora = new Date();
  for (const s of registros) {
    if (!s.sesionId) continue;
    const base={id:s._id,canalId:s.canalId,destino:s.destino,sesion:s.sesionId,activa:false};
    let activa = s.activa===true, canal;
    const control=await aux(CTRL,s);
    if (control?.motivoFin) activa=false;
    if (activa) {
      const eo=await uno(EO,s.eoId);
      canal=await uno(COL.CANALES,s.canalRegistroId);
      if (!eo || eo.app!=='TVD'||eo.activo!==true||canal?.codigo!==s.canalId||!rtmpsMotorHabilitado(eo,canal?.codigo)||!await rtmpsCanalElegible(canal,eo.codigoContexto)) {
        await marcarControl(s,{motivoFin:'CANAL_NO_DISPONIBLE',finalizadaEn:ahora}); activa=false;
      } else {
        let acceso;
        try { acceso=await accesoMotor(eo); }
        catch (_) { acceso=null; } // falla de verificación: no renovar lease, no autorizar.
        if (!acceso) { salidas.push(base); continue; }
        if (!acceso.habilitado) {await marcarControl(s,{motivoFin:'SUSCRIPCION',finalizadaEn:ahora});activa=false;}
        else {
          await terminoEO(s,control,ahora);
          if ((await aux(CTRL,s))?.motivoFin) activa=false;
          if (activa) {
            // Acotar autorización temporal a los vencimientos ya conocidos.
            const fines=[Date.now()+LEASE*1000,acceso.hasta?ms(acceso.hasta):Infinity,
              s.modo==='TIEMPO'?ms(s.terminoEn):Infinity,
              Number(s.topeSeg)>0?ms(s.iniciadaEn)+Number(s.topeSeg)*1000:Infinity];
            const vence=Math.min(...fines);
            if (vence<=Date.now()) {salidas.push(base);continue;}
            try {salidas.push({...base,activa:true,ruta:rutaRtmpEO(canal),url:validarUrlEO(s.destino,s.rtmpsUrl),clave:validarClaveEO(s.secretoClave),venceEn:new Date(vence).toISOString()});}
            catch (_) {await marcarControl(s,{motivoFin:'CONFIG_INVALIDA',finalizadaEn:ahora});salidas.push(base);}
            continue;
          }
        }
      }
    }
    salidas.push(base);
  }
  return {ok:true,protocolo:2,habilitado:true,leaseSeg:LEASE,salidas};
}
const ESTADOS_EO = ['CONECTANDO','RECONECTANDO','TRANSMITIENDO','ERROR','DETENIDA'];
const ERRORES_EO = ['','FFMPEG_TERMINO','FFMPEG_NO_INICIO','SIN_PROGRESO','AUTORIZACION_VENCIDA','CONFIG_INVALIDA'];
async function registrarEstadoVpsEO(datos) {
  if (datos?.protocolo!==2||typeof datos.id!=='string'||!/^rtmps-[a-f0-9]{32}$/.test(datos.id)) return {ok:false,codigo:'CONTRATO_INVALIDO'};
  const s=await uno(COL.SALIDAS,datos.id);
  if (!s||s.tipoRegistro!==CFG||s.canalId!==datos.canalId||s.destino!==datos.destino||s.sesionId!==datos.sesion) return {ok:false,codigo:'SESION_NO_VIGENTE'};
  if (!RTMPS_MOTOR_VALIDADO && (s.eoId!==RTMPS_PILOTO_EO||s.canalId!==RTMPS_PILOTO_CANAL)) return {ok:false,codigo:'MOTOR_RTMPS_NO_VALIDADO'};
  if (!ESTADOS_EO.includes(datos.estado)||!ERRORES_EO.includes(datos.error||'')) return {ok:false,codigo:'ESTADO_INVALIDO'};
  const id=auxId(EST,s);
  await wixData.save(COL.SALIDAS,{...contextoRegistro(s,EST,id),estadoVps:datos.estado,errorVps:datos.error||'',
    desdeVps:fechaValida(datos.desde)||new Date(),reportadoVps:new Date()},WRITE);
  return {ok:true};
}
