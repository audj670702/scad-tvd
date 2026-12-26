import { randomUUID as tvdDriveId } from 'crypto';
import { crearGestionCargaDrive } from 'backend/tvdDriveCarga';
import { sysDriveEstado, sysDriveAsegurarCarpeta, sysDriveCrearSesionCarga, sysDriveInfoArchivo } from 'backend/sysGoogleDrive';
import { leerProgramacion, guardarProgramacion, prepararCompraProgramacion, vincularCompraProgramacion, recuperarCompraProgramacion, agregarDisponibilidadProgramacion } from 'backend/tvdProgramacion';
import { ejecutarSuperposiciones, agregarSuperposicionesPublicas } from 'backend/tvdSuperposiciones';
// TV DIGITAL · backend/tvdPanel.web.js · v2.7.15-rtmps-comercial-borrador
// v2.7.15: complemento RTMPS, exclusivo de canales VPS propios; motor aún no habilitado.
// v2.7.13: disponibilidad de Programación pública en el monitor autenticado.
// v2.7.4: informa el total de playlists disponibles en YouTube.
// v2.7.3: precisión de tipos en contratos de Wix y solicitudes EO.
// v2.7.2: edición explícita de parrilla virtual; conserva fuentes heredadas.
// v2.6.7: diagnóstico de datos de contratación y orden comercial.
// v2.6.6: el monitor aplica el filtro comercial de la oferta pública.
// v2.6.5: alta comercial al ingreso sin EO; reutiliza SYS y tvdComercial.
// v2.6.4: vigencia TVD por enlace comercial; compatibilidad EOs históricas.
// v2.6.3: cupos de canales propios por tipo según TVD_ConfigEO.
// v2.6.2: autorización funcional por TVD_USR, titular y asistencia SYS por EO.
// Propietaria: enteOperador. Distribución: eoCompartidas y publicarHub.
import wixData from 'wix-data';
import { obtenerFilas as obtenerFilasRevision, revisionesParrilla, prepararRevisionParrilla } from 'backend/tvdNucleo';
import { orders as catOrders } from 'wix-pricing-plans.v2';
import { elevate } from 'wix-auth';
import * as catCrypto from 'crypto';
import { getSecret as catGetSecret } from 'wix-secrets-backend';
import { fetch as catFetch } from 'wix-fetch';

import { mediaManager } from 'wix-media-backend';
import { Buffer } from 'buffer';
import { tvdResumenAudienciaEO, tvdResumenAudienciaCanal, tvdRegistrarAudienciaPanel } from 'backend/tvdPublico';
import { tvdVigenciaEO, tvdProvisionarCompra, tvdFiltrarOfertaPublica, tvdPrepararCompraCanal, tvdCanalesCompraEstado, tvdCanalComercialDisponible, tvdBloqueoCanales } from 'backend/tvdComercial';
import { webMethod, Permissions } from 'wix-web-module';
import { currentMember } from 'wix-members-backend';
import {
  COL, urlLogotipoCanal, estadoRecepcionCanal,
  referenciaYoutubeEO, consultarPlaylistYoutubeEO,
  OPC,
  TIPOS_FILA,
  texto,
  segundos,
  normalizarCodigo,
  inferirTipoFuente,
  resolverPlaylistId,
  duracionPlaylistActiva,
  calcularLineaDeTiempo,
  obtenerEstadoCanal,
  ORIGEN_CICLO, listarCanalesPublicos
} from 'backend/tvdNucleo';
import { DESTINOS, MODOS, normalizarDestino, obtenerSalida, guardarRegistro, resumenSalida, evaluarTermino } from 'backend/tvdSalidas';
const COLECCION_ADMIN = 'QTD_Administradores';
const ESCRITURA = { suppressAuth: true };
const APP_TVD = 'TVD';
const COLECCION_EO = 'SCaD_EO';
// ---------------------------------------------------------------- acceso
async function administradorActual() {
let miembro = null;
try {
    miembro = await currentMember.getMember();
  } catch (_) {
return null;
  }
const memberId = miembro?._id || '';
if (!memberId) return null;
const r = await wixData
    .query(COLECCION_ADMIN)
    .eq('memberId', memberId)
    .eq('activo', true)
    .limit(1)
    .find(OPC);
const admin = r.items[0];
return admin ? { memberId, nombre: admin.nombre || 'Administrador', rol: admin.rol || 'ADMIN' } : null;
}
async function exigirAdministrador() {
const admin = await administradorActual();
if (!admin) throw new Error('NO_AUTORIZADO');
return admin;
}
async function registrar(admin, accion, canalId = '', detalle = '') {
try {
await wixData.insert(COL.BITACORA, {
      accion: texto(accion, 80),
      canalId: normalizarCodigo(canalId),
      detalle: texto(detalle, 1000),
      adminMemberId: admin.memberId,
      adminNombre: admin.nombre,
      fecha: new Date()
    }, ESCRITURA);
  } catch (error) {
    console.warn('TVD: no se pudo registrar en bitácora:', error);
  }
}
function fecha(valor) {
if (!valor) return null;
const f = new Date(valor);
return Number.isNaN(f.getTime()) ? null : f;
}
export const tvdAcceso = webMethod(Permissions.Anyone, async () => {
let miembro = null;
try { miembro = await currentMember.getMember(); } catch (_) { miembro = null; }
if (!miembro?._id) return { autorizado: false, motivo: 'NO_LOGIN' };
const admin = await administradorActual();
if (!admin) return { autorizado: false, motivo: 'NO_AUTORIZADO' };
return { autorizado: true, administrador: { nombre: admin.nombre, rol: admin.rol } };
});
// Consulta administrativa: la vigencia y sus efectos pertenecen al módulo común SYS.
export const tvdListarSuscripciones = webMethod(Permissions.SiteMember, async () => {
  await exigirAdministrador();
  const eos=await listarCompleto(wixData.query(COLECCION_EO).eq('app',APP_TVD).eq('activo',true).ascending('codigoEO'));
  const suscripciones=[];
  for(const eo of eos){
    const base={codigoEO:eo.codigoEO,nombre:eo.nombreVisible||eo.nombre||eo.codigoEO};
    try{
      const vigente=await tvdVigenciaEO(eo);
      suscripciones.push({...base,vigente,estado:vigente?'VIGENTE':'SIN_VIGENCIA'});
    }catch(error){console.warn('TVD · SYS Comercial',eo.codigoEO,error);suscripciones.push({...base,vigente:false,estado:'ERROR_VERIFICACION'});}
  }
  return {planId:'983d6ede-7678-4ac7-a367-1046de1308a6',planNombre:'TV Digital',fuente:'SYS',suscripciones};
});
// ---------------------------------------------------------------- canales
async function listarCompleto(consulta) {
  let pagina = await consulta.limit(100).find(OPC);
  const items = [...pagina.items];
  while (pagina.hasNext()) { pagina = await pagina.next(); items.push(...pagina.items); }
  return items;
}
function resumenCanalGestion(c) {
  return { _id:c._id, codigo:c.codigo, numero:c.numero, nombre:c.nombre, tipo:c.tipo,
    activo:c.activo === true, ...configuracionDistribucion(c) };
}
export const tvdListarCanales = webMethod(Permissions.SiteMember, async (opciones = {}) => {
  await exigirAdministrador();
  const canales = await listarCompleto(wixData.query(COL.CANALES).ascending('orden'));
  if (opciones?.gestionEO === true) {
    const eos = await listarCompleto(wixData.query(COLECCION_EO).eq('app',APP_TVD).eq('activo',true).ascending('codigoEO'));
    return { canales:canales.map(resumenCanalGestion), cicloOrigen:ORIGEN_CICLO,
      eos:eos.filter(e => e.codigoContexto).map(e => ({ codigoEO:e.codigoEO,
        codigoContexto:e.codigoContexto, nombre:e.nombreVisible || e.nombre || e.codigoEO })) };
  }
  return { canales:canales.map(({ tokenVps, ...c }) => c), cicloOrigen:ORIGEN_CICLO };
});
function configuracionDistribucion(c = {}) {
  return { enteOperador:typeof c.enteOperador === 'string' ? c.enteOperador : '',
    eoCompartidas:Array.isArray(c.eoCompartidas) ? [...new Set(c.eoCompartidas.filter(e => typeof e === 'string' && e))].sort() : [],
    publicarHub:c.publicarHub === true, esInsigniaEO:c.esInsigniaEO === true };
}
function validarConfiguracion(c) {
  if(c && c.esInsigniaEO !== undefined && typeof c.esInsigniaEO !== 'boolean') throw new Error('INSIGNIA_INVALIDA');
  if (!c || typeof c.enteOperador !== 'string' || !Array.isArray(c.eoCompartidas) ||
    c.eoCompartidas.some(e => typeof e !== 'string' || !e.trim() || e.length > 200) ||
    typeof c.publicarHub !== 'boolean' || c.enteOperador.length > 200) throw new Error('CONFIGURACION_INVALIDA');
  return configuracionDistribucion({ enteOperador:c.enteOperador.trim(),
    eoCompartidas:c.eoCompartidas.map(e => e.trim()), publicarHub:c.publicarHub,esInsigniaEO:c.esInsigniaEO === true });
}
// ---------------------------------------------------------------- cupos contractuales TVD
const CUPO_READ = { suppressAuth:true, consistentRead:true };
const CMS_CUPOS_TVD = 'TVD_ConfigEO';
const refCupo = v => typeof v === 'string' ? v : String(v?._id || v?.id || '');
const tipoCupo = v => v === 'VIRTUAL' ? 'VIRTUAL' : v === 'VPS' ? 'VPS' : '';
// Serializa las modificaciones de canales dentro de una instancia del backend.
let colaCanales = Promise.resolve();
function serializarCanales(fn) {
  const tarea = colaCanales.then(fn,fn);
  colaCanales = tarea.catch(()=>{});
  return tarea;
}
async function validarCupoCanal(actual, propietario, tipo) {
  const anterior = configuracionDistribucion(actual || {}).enteOperador;
  const refAnterior = refCupo(actual?.eoTitular);
  const cambiaPropietario = anterior !== propietario;
  const cambiaTipo = tipoCupo(actual?.tipo) !== tipoCupo(tipo);
  if(actual?.tvdContratoCanal&&(cambiaPropietario||cambiaTipo||String(actual.tvdContratoCanal).startsWith('RESERVA:')))throw new Error('CANAL_COMERCIAL_ASIGNACION_PROTEGIDA');
  if (!cambiaPropietario && !cambiaTipo) return;
  // No alterar referencias de propiedad nuevas mediante el flujo heredado.
  if (refAnterior && cambiaPropietario) throw new Error('Este canal tiene una referencia de titularidad que requiere normalización antes de reasignarlo.');
  if (!propietario && !refAnterior) return;
  const clase = tipoCupo(tipo);
  if (!clase) throw new Error('Tipo de canal no válido para el cupo contractual.');
  const result = await wixData.query(COLECCION_EO).eq('app',APP_TVD).eq('codigoContexto',propietario).eq('activo',true).limit(2).find(CUPO_READ);
  if (result.items.length !== 1) throw new Error('EO_NO_DISPONIBLE');
  const eo = result.items[0];
  if (refAnterior && refAnterior !== eo._id) throw new Error('Referencias de titularidad inconsistentes; revisa el canal antes de modificarlo.');
  const configs = await wixData.query(CMS_CUPOS_TVD).eq('eo',eo._id).limit(2).find(CUPO_READ);
  if (configs.items.length !== 1) throw new Error(configs.items.length ? 'Configuración de límites duplicada en Panel SYS.' : 'Configura primero los límites de canales de esta EO en Panel SYS.');
  const config = configs.items[0];
  const virtuales = config.limiteCanalesVirtuales, digitales = config.limiteCanalesDigitales;
  if (![virtuales,digitales].every(v=>Number.isSafeInteger(v)&&v>=0)) throw new Error('Límites de canales inválidos; revisa la configuración en Panel SYS.');
  // Contar propiedad, no distribución ni estado activo. Un canal inactivo sigue asignado.
  // Leer ambos campos de propiedad durante la transición, sin contar dos veces.
  let pagina = await wixData.query(COL.CANALES).limit(100).find(CUPO_READ);
  const propios = new Set();
  while (true) {
    for (const canal of pagina.items) {
      if (canal._id === actual?._id || tipoCupo(canal.tipo) !== clase || canal.tvdContratoCanal) continue;
      if (canal.enteOperador === propietario || refCupo(canal.eoTitular) === eo._id) propios.add(canal._id);
    }
    if (!pagina.hasNext()) break;
    pagina = await pagina.next();
  }
  const limite = clase === 'VIRTUAL' ? virtuales : digitales;
  const etiqueta = clase === 'VIRTUAL' ? 'virtuales' : 'digitales';
  if (propios.size >= limite) throw new Error(`Límite de canales ${etiqueta} alcanzado para ${eo.codigoEO}: ${propios.size} asignados / ${limite} autorizados.`);
}
async function guardarDistribucionCanal(datos, admin) {
  const codigo = normalizarCodigo(datos.codigo);
  const id = texto(datos._id,80);
  if (!/^CH\d{2}$/.test(codigo) || !id) throw new Error('CANAL_REQUERIDO');
  const anterior = validarConfiguracion(datos.estadoAnterior);
  const nueva = validarConfiguracion(datos);
  nueva.eoCompartidas = nueva.eoCompartidas.filter(e => e !== nueva.enteOperador);
  const actual = await wixData.get(COL.CANALES,id,CUPO_READ);
  if (!actual || actual.codigo !== codigo) throw new Error('CANAL_NO_ENCONTRADO');
  const guardada = configuracionDistribucion(actual);
  if (JSON.stringify(guardada) !== JSON.stringify(anterior)) throw new Error('CONFIGURACION_MODIFICADA_RECARGA');
  const eos = await listarCompleto(wixData.query(COLECCION_EO).eq('app',APP_TVD).eq('activo',true));
  const disponibles = new Set(eos.map(e => e.codigoContexto).filter(Boolean));
  const comprobar = [nueva.enteOperador,...nueva.eoCompartidas].filter(Boolean);
  for (const contexto of comprobar) {
    const conservado = contexto === nueva.enteOperador
      ? contexto === guardada.enteOperador
      : guardada.eoCompartidas.includes(contexto);
    if (!disponibles.has(contexto) && !conservado) throw new Error('EO_NO_DISPONIBLE');
  }
  if(actual.tvdContratoCanal&&nueva.esInsigniaEO)throw new Error('CANAL_SECUNDARIO_NO_INSIGNIA');
  if (nueva.esInsigniaEO) {
    if (!nueva.enteOperador) throw new Error('INSIGNIA_REQUIERE_EO_PROPIETARIA');
    if (actual.activo !== true) throw new Error('INSIGNIA_REQUIERE_CANAL_ACTIVO');
    const otros=await listarCompleto(wixData.query(COL.CANALES).eq('enteOperador',nueva.enteOperador));
    if (otros.some(c => c._id !== actual._id && c.esInsigniaEO === true)) throw new Error('EO_YA_TIENE_INSIGNIA_DESMARCA_LA_ANTERIOR');
  }
  if (JSON.stringify(guardada) === JSON.stringify(nueva)) return { ok:true, canal:resumenCanalGestion(actual) };
  await validarCupoCanal(actual,nueva.enteOperador,actual.tipo);
  const resultado = await wixData.update(COL.CANALES,{ ...actual, ...nueva },ESCRITURA);
  await registrar(admin,'CANAL_DISTRIBUCION_GUARDADA',codigo,
    JSON.stringify({ anterior:guardada, nueva }));
  return { ok:true, canal:resumenCanalGestion(resultado) };
}
async function asignarEOCanal(datos, admin) {
  const codigo = normalizarCodigo(datos.codigo);
  const id = texto(datos._id,80);
  if (!/^CH\d{2}$/.test(codigo) || !id) throw new Error('CANAL_REQUERIDO');
  if (typeof datos.enteOperador !== 'string' || typeof datos.enteOperadorAnterior !== 'string') throw new Error('DATOS_INCOMPLETOS');
  const contexto = datos.enteOperador.trim();
  if (contexto.length > 200) throw new Error('EO_INVALIDA');
  if (contexto) {
    const eos = await wixData.query(COLECCION_EO).eq('codigoContexto',contexto).eq('app',APP_TVD).eq('activo',true).limit(2).find(CUPO_READ);
    if (eos.items.length !== 1) throw new Error('EO_NO_DISPONIBLE');
  }
  const actual = await wixData.get(COL.CANALES,id,CUPO_READ);
  if (!actual || actual.codigo !== codigo) throw new Error('CANAL_NO_ENCONTRADO');
  const anterior = actual.enteOperador || '';
  if (anterior !== datos.enteOperadorAnterior) throw new Error('ASIGNACION_MODIFICADA_RECARGA');
  if (anterior === contexto) return { ok:true, canal:resumenCanalGestion(actual) };
  await validarCupoCanal(actual,contexto,actual.tipo);
  const guardado = await wixData.update(COL.CANALES,{ ...actual, enteOperador:contexto, esInsigniaEO:anterior === contexto && actual.esInsigniaEO === true, eoCompartidas:configuracionDistribucion(actual).eoCompartidas.filter(e => e !== contexto) },ESCRITURA);
  await registrar(admin,'CANAL_EO_ASIGNADA',codigo,`${anterior || 'SIN EO'} → ${contexto || 'SIN EO'}`);
  return { ok:true, canal:resumenCanalGestion(guardado) };
}
export const tvdGuardarCanal = webMethod(Permissions.SiteMember, async (datos = {}) => {
const admin = await exigirAdministrador();
return serializarCanales(()=>tvdBloqueoCanales(async()=>{
if (datos?.accion === 'GUARDAR_DISTRIBUCION') return guardarDistribucionCanal(datos,admin);
if (datos?.accion === 'ASIGNAR_EO') return asignarEOCanal(datos,admin);
const codigo = normalizarCodigo(datos.codigo);
if (!/^CH\d{2}$/.test(codigo)) throw new Error('CODIGO_INVALIDO');
const tipo = texto(datos.tipo, 20).toUpperCase() === 'VPS' ? 'VPS' : 'VIRTUAL';
const dePanel = tipo === 'VIRTUAL' && texto(datos.origen, 20).toUpperCase() === 'PLAYLIST_PANEL';
let playlistInterna = '';
if (dePanel) {
    playlistInterna = await resolverPlaylistId(datos.playlistInterna);
if (!playlistInterna) throw new Error('PLAYLIST_REQUERIDA');
if ((await duracionPlaylistActiva(playlistInterna)) <= 0) throw new Error('PLAYLIST_SIN_DURACION');
  }
const registro = {
    codigo,
    numero: Number(codigo.slice(2)),
    nombre: texto(datos.nombre, 80),
    descripcion: texto(datos.descripcion, 500),
    tipo,
    rutaHls: tipo === 'VPS' ? texto(datos.rutaHls, 500) : '',
    playlistYoutube: tipo === 'VIRTUAL' && !dePanel ? texto(datos.playlistYoutube, 120) : '',
    playlistInterna,
    espacio: texto(datos.espacio, 40).toLowerCase(),
    orden: Number(datos.orden) || Number(codigo.slice(2)),
    activo: datos.activo === true
  };
if (!registro.nombre) throw new Error('NOMBRE_REQUERIDO');
const existente = await wixData.query(COL.CANALES).eq('codigo', codigo).limit(2).find(CUPO_READ);
if (existente.items.length > 1) throw new Error('CODIGO_DUPLICADO');
const actual = existente.items[0];
if (datos._id && actual && actual._id !== datos._id) throw new Error('CODIGO_DUPLICADO');
if (!datos._id && actual) throw new Error('CODIGO_DUPLICADO');
if(actual?.tvdContratoCanal&&!await tvdCanalComercialDisponible(actual))throw new Error('CANAL_COMERCIAL_NO_VIGENTE');
if (actual) await validarCupoCanal(actual,configuracionDistribucion(actual).enteOperador,tipo);
const guardado = actual
    ? await wixData.update(COL.CANALES, { ...actual, ...registro }, ESCRITURA)
    : await wixData.insert(COL.CANALES, registro, ESCRITURA);
await registrar(admin, actual ? 'CANAL_EDITADO' : 'CANAL_CREADO', codigo, registro.nombre);
return { ok: true, canal: guardado };
}));
});
// ---------------------------------------------------------------- parrilla (secuencia en ciclo)
// La parrilla es una lista ordenada (campo `orden`). Inicio y fin se calculan; no se capturan.
// Sólo "Transmitir ahora" corta la señal; agregar, reordenar o activar es programación.
async function filasOrdenadas(cod) {
const r = await wixData.query(COL.PARRILLA).eq('canalId', cod)
    .ascending('orden').ascending('_createdDate').limit(1000).find(OPC);
return r.items;
}
/** Renumera `orden` 1..n según la lista de registros recibida (sólo escribe los que cambian). */
async function renumerar(registros) {
let orden = 1;
for (const e of registros) {
if (Number(e.orden) !== orden) {
await wixData.update(COL.PARRILLA, { ...e, orden }, ESCRITURA);
    }
    orden += 1;
  }
}
function resumenFila(f) {
return {
    _id: f._id,
    posicion: f.posicion,
    orden: f.orden,
    titulo: f.titulo || '',
    descripcion: f.descripcion || '',
    tipo: f.tipo,
    tipoContenido: f.tipoFuente==='DRIVE'?'VIDEO_CANAL':f.tipo,
    tipoFuente: f.tipoFuente || '',
    contenidoId: f.contenidoId || '',
    catalogoId: f.catalogoId || '',
    url: f.url || '',
    playlistNombre: f.playlistNombre || '',
    duracion: f.duracion,
    duracionSegundos: Number(f.duracionSegundos) || 0,
    activa: f.activa,
    visibleProgramacion: f.visibleProgramacion !== false,
    reproducible: f.reproducible,
    inicio: f.inicio || null,
    fin: f.fin || null,
    estado: f.estado || '',
    videos: f.videos.map((v) => ({ titulo: v.titulo, duracion: v.duracion }))
  };
}
/** Parrilla completa del canal con horarios calculados, al aire y siguiente. */
async function op_tvdParrilla(admin, canalId) {
const lt = await calcularLineaDeTiempo(canalId);
return {
    canal: lt.canal ? { codigo: lt.canal.codigo, nombre: lt.canal.nombre, tipo: lt.canal.tipo, rutaHls: lt.canal.rutaHls || '' } : null,
    filas: lt.filas.map(resumenFila),
    alAire: lt.alAire,
    siguiente: lt.siguiente,
    real: lt.real === true,
    vpsRelleno: lt.vpsRelleno === true,
    anclaDesde: lt.anclaDesde || null,
    ahora: lt.ahora
  };
}
export const tvdParrilla = webMethod(Permissions.SiteMember, async (canalId) => op_tvdParrilla(await exigirAdministrador(), canalId));
/**
 * Agrega o edita una fila.
 * posicion: 'FINAL' (predeterminado al agregar), 'ACTUAL' (al editar) o un número 1..n.
 */
async function exigirParrillaSinRevision(codigo) {
 if(await revisionesParrilla.leer(codigo))throw new Error('Edita la parrilla desde el Panel TVD EO y pulsa Guardar.');
}
async function parrillaHeredada(codigo) {
 const filas=await filasOrdenadas(codigo);
 const revision=catCrypto.createHash('sha256').update(JSON.stringify(filas)).digest('hex');
 return {revision,filas,desde:null};
}
async function conOrdenCorteVps(codigo, ejecutar) {
 const llave='corte-vps-'+codigo, mutex='bloqueo-'+llave;
 try{await wixData.insert(CAT_CONFIG,{_id:mutex},ESCRITURA);}
 catch(error){if(error?.code!=='WDE0074')throw error;throw new Error('Ya hay una orden de transmisión en proceso para este canal.');}
 try{
  const [solicitud,estado]=await Promise.all([catGet(CAT_CONFIG,llave),obtenerEstadoCanal(codigo)]);
  if(solicitud?.corteSolicitado){
   const acuse=estado?.ordenCorte;
   const confirmado=Date.parse(String(acuse?.firma||'').split('|')[1])===new Date(solicitud.corteSolicitado).getTime();
   if(!confirmado||!['ejecutada','fallida'].includes(acuse?.estado))throw new Error('El canal todavía está procesando la orden de transmisión anterior.');
  }
  const fecha=new Date();
  await wixData.save(CAT_CONFIG,{_id:llave,corteSolicitado:fecha},ESCRITURA);
  try{return await ejecutar(fecha);}
  catch(error){await wixData.remove(CAT_CONFIG,llave,ESCRITURA);throw error;}
 }finally{
  try{await wixData.remove(CAT_CONFIG,mutex,ESCRITURA);}
  catch(error){console.error('No se pudo liberar el candado de escritura de la orden',codigo,error?.code);}
 }
}

const TVD_BORRADOR_COLECCION = 'TVD_ParrillaRevisiones';
const idBorradorPanel = codigo => 'borrador-panel-' + codigo;

async function obtenerBorradorPanel(c, codigo) {
 const r = await wixData.query(TVD_BORRADOR_COLECCION)
   .eq('_id', idBorradorPanel(codigo)).eq('eoId', c.eo._id)
   .limit(1).find({ ...OPC, consistentRead: true });
 const ficha = r.items[0];
 return ficha ? { canal: codigo, revision: ficha.revisionBase, filas: ficha.filasBorrador } : null;
}

async function prepararFilaVideoCanal(c, canal, datos) {
 if (canal.codigo !== 'CH02' || canal.tipo !== 'VPS') throw new Error('VIDEO_CANAL_NO_HABILITADO');
 const id = texto(datos.contenidoId,80);
 if (!id) throw new Error('VIDEO_CANAL_REQUERIDO');
 const r = await wixData.query('TVD_CargasDrive').eq('_id',id).eq('eoId',c.eo._id)
   .eq('canal',canal.codigo).eq('estado','EN_VALIDACION').limit(1).find(OPC);
 const ficha = r.items[0];
 const duracion = segundos(ficha?.duracionSegundos);
 if (!ficha || !/^[A-Za-z0-9_-]{16,128}$/.test(ficha.driveId || '') || !duracion) {
   throw new Error('VIDEO_CANAL_NO_DISPONIBLE');
 }
 // Mantener el contrato URL del motor. El identificador de Drive sale del CMS.
 return {
   canalId:canal.codigo,tipoContenido:'URL',tipoFuente:'DRIVE',contenidoId:ficha._id,
   catalogoId:'',url:'https://drive.google.com/file/d/'+ficha.driveId+'/view',
   titulo:texto([ficha.programa,ficha.tituloEmision].filter(Boolean).join(' · '),180),
   descripcion:texto(ficha.resena,1000),duracionSegundos:duracion,publicado:datos.publicado!==false
 };
}

function estadoParrillaVps(programada, estado, ahora) {
 if(!programada)return null;
 const reporte=estado?.estadoParrillaVps;
 const corresponde=reporte?.revision===programada.revision;
 const orden=estado?.ordenCorte;
 const corte=estado?.revisionCorteSolicitado===programada.revision;
 const ordenVigente=corte&&Date.parse(String(orden?.firma||'').split('|')[1])===new Date(estado.anclaDesde).getTime();
 if(corresponde&&reporte.estado==='fallida'||ordenVigente&&orden.estado==='fallida'){
  return {codigo:'atencion',mensaje:'El VPS reportó un problema al iniciar la parrilla.'};
 }
 if(corresponde&&reporte.estado==='alAire'||ordenVigente&&orden.estado==='ejecutada'){
  return {codigo:'aire',mensaje:'En transmisión'};
 }
 if(corte)return {codigo:'corte',mensaje:'Corte autorizado · Preparando'};
 if(corresponde&&reporte.estado==='lista'&&Number(programada.desde)>ahora){
  return {codigo:'lista',mensaje:'Lista · Esperando fin del video'};
 }
 return {codigo:'prepara',mensaje:'Preparando · Pendiente de confirmación del VPS'};
}

async function guardarParrillaDesdeEO(c,d) {
 const canal=await canalEO(c,d.canalId,true);
 exigirParrillaEditable(canal);
 const codigo=canal.codigo;
 const guardado=await revisionesParrilla.guardar(codigo,async estado=>{
  const heredadas=await parrillaHeredada(codigo);
  return prepararRevisionParrilla({
   canalId:codigo,revision:d.revision,filas:d.filas,estado,heredadas,modoAplicacion:'fin',
   ahora:Date.now(),finVideo:undefined,
   resolverCorte:async()=>{
    const linea=await calcularLineaDeTiempo(codigo);
    return {ahora:linea.ahora.getTime(),finVideo:linea.alAire?.videoFin?.getTime()};
   },
   crearId:()=>catCrypto.randomBytes(16).toString('hex'),
   validarFuente:async datos=>{
    const fila={...datosEO(datos),canalId:codigo};
    fila.tipoContenido=texto(fila.tipoContenido,40).toUpperCase();
    if(fila.tipoContenido==='VIDEO_CANAL'||fila.tipoFuente==='DRIVE')return prepararFilaVideoCanal(c,canal,fila);
    if(fila.tipoContenido==='PLAYLIST')await playlistEO(c,await resolverPlaylistId(fila.contenidoId));
    if(fila.tipoContenido==='URL'&&fila.tipoFuente!=='YOUTUBE_PLAYLIST'&&!fila.catalogoId)fila.url=referenciaYoutubeEO(fila.url,false);
    if(fila.catalogoId) {
     const item=await wixData.get(COL.CATALOGO,texto(fila.catalogoId,80),OPC);
     if(!item||item.enteOperador!==c.eo._id)throw new Error('CATALOGO_NO_AUTORIZADO');
    }
    return prepararFilaParrilla(fila);
   }
  });
 });
 return {ok:true,revisionParrilla:guardado.programada.revision,desde:guardado.programada.desde};
}

async function prepararFilaParrilla(datos = {}) {
const cod = normalizarCodigo(datos.canalId);
const tipo = texto(datos.tipoContenido, 40).toUpperCase();
if (!cod) throw new Error('CANAL_REQUERIDO');
if (!TIPOS_FILA.includes(tipo)) throw new Error('TIPO_INVALIDO');
const canal = await wixData.query(COL.CANALES).eq('codigo', cod).limit(1).find(OPC);
if (!canal.items.length) throw new Error('CANAL_NO_ENCONTRADO');
const registro = {
    canalId: cod,
    tipoContenido: tipo,
    titulo: texto(datos.titulo, 180),
    descripcion: texto(datos.descripcion, 1000),
    publicado: datos.publicado !== false,
    contenidoId: '',
    catalogoId: '',
    url: '',
    tipoFuente: '',
    duracionSegundos: 0
  };
if (tipo === 'PLAYLIST') {
const playlistId = await resolverPlaylistId(datos.contenidoId);
if (!playlistId) throw new Error('PLAYLIST_REQUERIDA');
if ((await duracionPlaylistActiva(playlistId)) <= 0) throw new Error('PLAYLIST_SIN_DURACION');
    registro.contenidoId = playlistId;
if (!registro.titulo) {
const p = await wixData.get(COL.PLAYLISTS, playlistId, OPC);
      registro.titulo = texto(p?.nombre, 180);
    }
  } else if(datos.tipoFuente==='YOUTUBE_PLAYLIST'){
    const pid=referenciaYoutubeEO(datos.url,true);
    registro.url='https://www.youtube.com/playlist?list='+pid;
    const videos=await consultarPlaylistYoutubeEO(registro.url);
    registro.tipoFuente='YOUTUBE_PLAYLIST';
    registro.duracionSegundos=videos.reduce((t,v)=>t+v.duracionSegundos,0);
    if(!registro.duracionSegundos)throw new Error('PLAYLIST_SIN_DURACION');
  } else {
const catalogoId = texto(datos.catalogoId, 80);
let url = texto(datos.url, 1500);
let duracion = segundos(datos.duracionSegundos);
if (catalogoId) {
const c = await wixData.get(COL.CATALOGO, catalogoId, OPC);
if (!c) throw new Error('CATALOGO_NO_ENCONTRADO');
if (!url && !texto(c.urlYoutube, 1500)) throw new Error('CATALOGO_SIN_YOUTUBE');
      url = url || texto(c.urlYoutube, 1500);
      duracion = duracion || segundos(c.duracion);
      registro.titulo = registro.titulo || texto(c.nombreVideo || c.titulo, 180);
      registro.catalogoId = catalogoId;
    }
if (!url) throw new Error('URL_REQUERIDA');
if (inferirTipoFuente(url) !== 'YOUTUBE') throw new Error('URL_NO_YOUTUBE');
if (duracion <= 0) throw new Error('DURACION_REQUERIDA');
    registro.url = url;
    registro.tipoFuente = 'YOUTUBE';
    registro.duracionSegundos = duracion;
  }
if (!registro.titulo) throw new Error('TITULO_REQUERIDO');
return registro;
}
async function op_tvdGuardarFila(admin, datos = {}) {
const cod = normalizarCodigo(datos.canalId);
await exigirParrillaSinRevision(cod);
const registro = await prepararFilaParrilla(datos);
const id = texto(datos._id, 80);
const lista = await filasOrdenadas(cod);
let guardado;
let resto = lista;
if (id) {
const actual = lista.find((e) => e._id === id);
if (!actual) throw new Error('FILA_NO_ENCONTRADA');
    guardado = await wixData.update(COL.PARRILLA, { ...actual, ...registro }, ESCRITURA);
    resto = lista.filter((e) => e._id !== id);
const pos = datos.posicion === 'ACTUAL' || datos.posicion === undefined
      ? lista.findIndex((e) => e._id === id)
      : (datos.posicion === 'FINAL' ? resto.length : Math.min(resto.length, Math.max(0, Number(datos.posicion) - 1)));
    resto.splice(pos, 0, guardado);
  } else {
    guardado = await wixData.insert(COL.PARRILLA, { ...registro, orden: lista.length + 1 }, ESCRITURA);
const pos = !datos.posicion || datos.posicion === 'FINAL'
      ? resto.length
      : Math.min(resto.length, Math.max(0, Number(datos.posicion) - 1));
    resto = [...resto];
    resto.splice(pos, 0, guardado);
  }
await renumerar(resto);
await registrar(admin, id ? 'FILA_EDITADA' : 'FILA_AGREGADA', cod, registro.titulo);
return { ok: true, fila: guardado };
}
export const tvdGuardarFila = webMethod(Permissions.SiteMember, async (datos = {}) => op_tvdGuardarFila(await exigirAdministrador(), datos));
/** Nuevo orden de la parrilla: recibe la lista de _id en el orden deseado. No corta la señal. */
async function op_tvdReordenarFilas(admin, canalId, ids = []) {
const cod = normalizarCodigo(canalId);
await exigirParrillaSinRevision(cod);
const lista = await filasOrdenadas(cod);
const porId = new Map(lista.map((e) => [e._id, e]));
const nuevo = (Array.isArray(ids) ? ids : []).map((x) => porId.get(x)).filter(Boolean);
  lista.forEach((e) => { if (!nuevo.includes(e)) nuevo.push(e); });
await renumerar(nuevo);
await registrar(admin, 'PARRILLA_REORDENADA', cod, '');
return { ok: true };
}
export const tvdReordenarFilas = webMethod(Permissions.SiteMember, async (canalId, ids = []) => op_tvdReordenarFilas(await exigirAdministrador(), canalId, ids));
async function op_tvdCambiarActiva(admin, id, activa) {
const actual = await wixData.get(COL.PARRILLA, texto(id, 80), OPC);
if (!actual) throw new Error('FILA_NO_ENCONTRADA');
await exigirParrillaSinRevision(actual.canalId);
await wixData.update(COL.PARRILLA, { ...actual, publicado: activa === true }, ESCRITURA);
await registrar(admin, activa === true ? 'FILA_ACTIVADA' : 'FILA_DESACTIVADA', actual.canalId, actual.titulo);
return { ok: true };
}
export const tvdCambiarActiva = webMethod(Permissions.SiteMember, async (id, activa) => op_tvdCambiarActiva(await exigirAdministrador(), id, activa));
async function op_tvdEliminarFila(admin, id) {
const actual = await wixData.get(COL.PARRILLA, texto(id, 80), OPC);
if (!actual) throw new Error('FILA_NO_ENCONTRADA');
await exigirParrillaSinRevision(actual.canalId);
await wixData.remove(COL.PARRILLA, actual._id, ESCRITURA);
await renumerar(await filasOrdenadas(actual.canalId));
await registrar(admin, 'FILA_ELIMINADA', actual.canalId, actual.titulo);
return { ok: true, id: actual._id };
}
export const tvdEliminarFila = webMethod(Permissions.SiteMember, async (id) => op_tvdEliminarFila(await exigirAdministrador(), id));
async function guardarEstado(canalId, cambios, admin) {
const cod = normalizarCodigo(canalId);
const actual = await obtenerEstadoCanal(cod);
const registro = { ...(actual || {}), canalId: cod, ...cambios, actualizadoPor: admin.nombre, actualizado: new Date() };
return actual ? wixData.update(COL.ESTADO, registro, ESCRITURA) : wixData.insert(COL.ESTADO, registro, ESCRITURA);
}
/** "Transmitir ahora": corte inmediato; la fila arranca ahora y el ciclo se recalcula desde ella. */
async function op_tvdTransmitirAhora(admin, canalId, filaId) {
const cod = normalizarCodigo(canalId);
const fila = (await obtenerFilasRevision(cod)).find(f=>f._id===texto(filaId,80));
if (!fila || fila.canalId !== cod) throw new Error('FILA_NO_ENCONTRADA');
if (fila.publicado === false) throw new Error('FILA_INACTIVA');
const canal=(await wixData.query(COL.CANALES).eq('codigo',cod).limit(1).find(OPC)).items[0];
const revision=(await revisionesParrilla.leer(cod))?.programada;
const guardar=fecha=>guardarEstado(cod, {
    revisionCorteSolicitado: revision?.filas.some(f=>f._id===fila._id)&&Number(revision.desde)<=fecha.getTime()?revision.revision:'',
    anclaEntradaId: fila._id,
    anclaDesde: fecha,
    manualEntradaId: '',
    manualDesde: null
  }, admin);
if(canal?.tipo==='VPS')await conOrdenCorteVps(cod,guardar);
else await guardar(new Date());
await registrar(admin, 'TRANSMITIR_AHORA', cod, fila.titulo);
return { ok: true };
}
export const tvdTransmitirAhora = webMethod(Permissions.SiteMember, async (canalId, filaId) => op_tvdTransmitirAhora(await exigirAdministrador(), canalId, filaId));
// ---------------------------------------------------------------- playlists
// Colecciones compartidas con el panel QTD actual (mismos campos y criterios).
// Blindaje: no se elimina una playlist en uso por la transmisión QTD activa
// ni por una entrada de la parrilla TVD.
const COLECCION_TRANSMISION_QTD = 'QTD_Transmision';
export const tvdListarPlaylists = webMethod(Permissions.SiteMember, async () => {
await exigirAdministrador();
const [listas, elementos] = await Promise.all([
    wixData.query(COL.PLAYLISTS).ascending('orden').limit(1000).find(OPC),
    wixData.query(COL.ELEMENTOS).eq('activo', true).limit(1000).find(OPC)
  ]);
return {
    playlists: listas.items.map((p) => {
const propios = elementos.items.filter((e) => e.playlistId === p._id);
return {
        _id: p._id,
        nombre: p.nombre || '',
        descripcion: p.descripcion || '',
        activa: p.activa === true,
        repetir: p.repetir !== false,
        orden: Number(p.orden) || 1,
        videos: propios.length,
        duracionSegundos: propios.reduce((t, e) => t + Math.max(0, Number(e.duracionSegundos) || 0), 0)
      };
    })
  };
});
export const tvdListarElementos = webMethod(Permissions.SiteMember, async (playlistId) => {
await exigirAdministrador();
const r = await wixData.query(COL.ELEMENTOS).eq('playlistId', texto(playlistId, 80))
    .ascending('orden').limit(1000).find(OPC);
return { elementos: r.items };
});
function firmaElementosPlaylist(elementos){
 return catCrypto.createHash('sha256').update(JSON.stringify(elementos.map(e=>[
  e._id,e.titulo,e.descripcion,e.tipoFuente,e.referenciaVideo,e.imagenPortada,e.duracionSegundos,e.activo,e.orden
 ]))).digest('hex');
}
async function guardarEdicionPlaylistEO(c,d){
 const playlist=await playlistEO(c,d._id);
 const nombre=texto(d.nombre,120);
 if(!nombre||!Array.isArray(d.elementos))throw new Error('Completa los datos de la playlist.');
 const llave='playlist-edit-'+playlist._id;
 try{await wixData.insert(CAT_CONFIG,{_id:llave},ESCRITURA);}
 catch(error){
  if(await catGet(CAT_CONFIG,llave))throw new Error('Ya hay un guardado en curso para esta playlist.');
  throw error;
 }
 try{
  const actuales=await listarCompleto(wixData.query(COL.ELEMENTOS).eq('playlistId',playlist._id).ascending('orden'));
  if(d.revisionPlaylist!==firmaElementosPlaylist(actuales))throw new Error('La playlist cambió en otra sesión. Actualiza antes de guardar.');
  const existentes=new Map(actuales.map(e=>[e._id,e]));
  const ids=new Set();
  const nuevos=[];
  for(const [i,entrada] of d.elementos.entries()){
   const fila=datosEO(entrada),id=texto(fila._id,80),anterior=existentes.get(id);
   if(!id||ids.has(id)||(!anterior&&!/^draft-\d+$/.test(id)))throw new Error('Hay elementos inválidos o repetidos.');
   ids.add(id);
   const orden=i+1;
   if(anterior&&!fila.modificado){
    nuevos.push({...anterior,orden,activo:fila.activo!==false});
    continue;
   }
   const externa=fila.origenContenido==='PLAYLIST_YOUTUBE';
   const referencia=referenciaYoutubeEO(fila.referenciaVideo||fila.url,externa);
   const url=externa?'https://www.youtube.com/playlist?list='+referencia:referencia;
   const duracionSegundos=externa?(await consultarPlaylistYoutubeEO(url)).reduce((s,v)=>s+v.duracionSegundos,0):fila.duracionSegundos;
   const generado='ple-'+catCrypto.randomBytes(16).toString('hex');
   nuevos.push({...anterior,...prepararElementoPlaylist({
    ...fila,playlistId:playlist._id,tipoFuente:externa?'YOUTUBE_PLAYLIST':'YOUTUBE',referenciaVideo:url,duracionSegundos
   }),_id:anterior?._id||generado,orden,registroElemento:anterior?.registroElemento||generado});
  }
  const compensaciones=[];
  try{
   for(const fila of nuevos){
    const anterior=existentes.get(fila._id);
    if(anterior&&firmaElementosPlaylist([anterior])===firmaElementosPlaylist([fila]))continue;
    if(anterior){
     await wixData.update(COL.ELEMENTOS,fila,ESCRITURA);
     compensaciones.push(()=>wixData.save(COL.ELEMENTOS,anterior,ESCRITURA));
    }else{
     await wixData.insert(COL.ELEMENTOS,fila,ESCRITURA);
     compensaciones.push(()=>wixData.remove(COL.ELEMENTOS,fila._id,ESCRITURA));
    }
   }
   for(const fila of actuales){
    if(ids.has(fila._id))continue;
    await wixData.remove(COL.ELEMENTOS,fila._id,ESCRITURA);
    compensaciones.push(()=>wixData.save(COL.ELEMENTOS,fila,ESCRITURA));
   }
   const guardada=await wixData.update(COL.PLAYLISTS,{...playlist,nombre,descripcion:texto(d.descripcion,1000),fechaActualizacion:new Date()},ESCRITURA);
   return {ok:true,playlist:guardada};
  }catch(error){
   for(const restaurar of compensaciones.reverse()){
    try{await restaurar();}
    catch(falla){console.error('No se pudo restaurar un elemento de playlist',falla?.code);}
   }
   throw error;
  }
 }finally{
  try{await wixData.remove(CAT_CONFIG,llave,ESCRITURA);}
  catch(error){console.error('No se pudo liberar la edición de playlist',error?.code);}
 }
}
async function guardarPlaylistCompletaEO(c,datos){
 const nombre=texto(datos.nombre,120),descripcion=texto(datos.descripcion,1000);
 if(!nombre)throw new Error('Escribe el nombre de la playlist.');
 if(!/^[a-f0-9-]{32,36}$/i.test(String(datos.borrador))||!Array.isArray(datos.elementos)||datos._id)throw new Error('Borrador de playlist inválido.');
 const firma=catCrypto.createHash('sha256').update(JSON.stringify([c.eo._id,datos.borrador,nombre,descripcion,datos.elementos])).digest('hex');
 const id='ply-'+firma.slice(0,32);
 const existe=await catGet(COL.PLAYLISTS,id);
 if(existe){
  if(existe.enteOperador!==c.admin.enteOperador)throw new Error('Playlist no autorizada.');
  return {ok:true,playlist:existe};
 }
 const registros=await Promise.all(datos.elementos.map(async (entrada,i)=>{
  const d=datosEO(entrada),externa=d.origenContenido==='PLAYLIST_YOUTUBE';
  const referencia=referenciaYoutubeEO(d.referenciaVideo||d.url,externa);
  const url=externa?'https://www.youtube.com/playlist?list='+referencia:referencia;
  const duracionSegundos=externa?(await consultarPlaylistYoutubeEO(url)).reduce((total,v)=>total+v.duracionSegundos,0):d.duracionSegundos;
  return {
   ...prepararElementoPlaylist({...d,playlistId:id,titulo:texto(d.titulo,180)||(externa?'Playlist de YouTube':''),tipoFuente:externa?'YOUTUBE_PLAYLIST':'YOUTUBE',referenciaVideo:url,duracionSegundos}),
   _id:id+'-'+i,orden:i+1,registroElemento:'PLE-'+firma.slice(0,20)+'-'+i
  };
 }));
 // La playlist se vuelve visible al insertar su registro, después de persistir todos los elementos.
 // Los IDs deterministas permiten reintentar la misma operación sin crear duplicados.
 for(const registro of registros){
  try{await wixData.insert(COL.ELEMENTOS,registro,ESCRITURA);}
  catch(error){if(!(await catGet(COL.ELEMENTOS,registro._id)))throw error;}
 }
 const playlist={
  _id:id,enteOperador:c.admin.enteOperador,nombre,descripcion,activa:true,repetir:true,orden:1,
  fechaActualizacion:new Date(),registroPlaylist:'PLY-'+firma.slice(0,20)
 };
 try{return {ok:true,playlist:await wixData.insert(COL.PLAYLISTS,playlist,ESCRITURA)};}
 catch(error){
  const guardada=await catGet(COL.PLAYLISTS,id);
  if(!guardada||guardada.enteOperador!==c.admin.enteOperador)throw error;
  return {ok:true,playlist:guardada};
 }
}
async function op_tvdGuardarPlaylist(admin, datos = {}) {
const registro = {
    ...(admin.enteOperador ? {enteOperador:admin.enteOperador} : {}),
    nombre: texto(datos.nombre, 120),
    descripcion: texto(datos.descripcion, 1000),
    activa: datos.activa !== false,
    repetir: datos.repetir !== false,
    orden: Number(datos.orden) || 1,
    fechaActualizacion: new Date()
  };
if (!registro.nombre) throw new Error('NOMBRE_REQUERIDO');
const id = texto(datos._id, 80);
let guardado;
if (id) {
const actual = await wixData.get(COL.PLAYLISTS, id, OPC);
if (!actual) throw new Error('PLAYLIST_NO_ENCONTRADA');
    guardado = await wixData.update(COL.PLAYLISTS, { ...actual, ...registro }, ESCRITURA);
  } else {
    guardado = await wixData.insert(COL.PLAYLISTS, { ...registro, registroPlaylist: `PLY-${Date.now()}` }, ESCRITURA);
  }
await registrar(admin, id ? 'PLAYLIST_EDITADA' : 'PLAYLIST_CREADA', '', registro.nombre);
return { ok: true, playlist: guardado };
}
export const tvdGuardarPlaylist = webMethod(Permissions.SiteMember, async (datos = {}) => op_tvdGuardarPlaylist(await exigirAdministrador(), datos));
async function op_tvdEliminarPlaylist(admin, playlistId) {
const id = texto(playlistId, 80);
if (!id) throw new Error('PLAYLIST_NO_ENCONTRADA');
const [enQtd, enTvd, enCanal] = await Promise.all([
    wixData.query(COLECCION_TRANSMISION_QTD).eq('playlistId', id).eq('activa', true).limit(1).find(OPC),
    wixData.query(COL.PARRILLA).eq('contenidoId', id).limit(1).find(OPC),
    wixData.query(COL.CANALES).eq('playlistInterna', id).limit(1).find(OPC)
  ]);
if (enQtd.items.length || enTvd.items.length || enCanal.items.length) throw new Error('PLAYLIST_EN_USO');
const actual = await wixData.get(COL.PLAYLISTS, id, OPC);
const elementos = await wixData.query(COL.ELEMENTOS).eq('playlistId', id).limit(1000).find(OPC);
for (const e of elementos.items) await wixData.remove(COL.ELEMENTOS, e._id, ESCRITURA);
await wixData.remove(COL.PLAYLISTS, id, ESCRITURA);
await registrar(admin, 'PLAYLIST_ELIMINADA', '', actual?.nombre || id);
return { ok: true, id, elementosEliminados: elementos.items.length };
}
export const tvdEliminarPlaylist = webMethod(Permissions.SiteMember, async (playlistId) => op_tvdEliminarPlaylist(await exigirAdministrador(), playlistId));
function segundosDesdeTexto(valor) {
if (typeof valor === 'number') return Math.max(0, Math.floor(valor));
const partes = String(valor || '').trim().split(':').map(Number);
if (!partes.length || partes.some((n) => Number.isNaN(n))) return 0;
if (partes.length === 3) return partes[0] * 3600 + partes[1] * 60 + partes[2];
if (partes.length === 2) return partes[0] * 60 + partes[1];
return Math.max(0, partes[0] || 0);
}
function prepararElementoPlaylist(datos = {}) {
const referencia = texto(datos.referenciaVideo, 1500);
const registro = {
    playlistId: texto(datos.playlistId, 80),
    titulo: texto(datos.titulo, 180),
    descripcion: texto(datos.descripcion, 1000),
    tipoFuente: texto(datos.tipoFuente, 30).toUpperCase() || inferirTipoFuente(referencia),
    referenciaVideo: referencia,
    imagenPortada: texto(datos.imagenPortada, 1500),
    duracionSegundos: segundosDesdeTexto(datos.duracionSegundos),
    activo: datos.activo !== false,
    fechaActualizacion: new Date()
  };
if (!registro.playlistId || !registro.titulo || !registro.referenciaVideo) throw new Error('DATOS_INCOMPLETOS');
if (registro.duracionSegundos <= 0) throw new Error('DURACION_REQUERIDA');
return registro;
}
async function op_tvdGuardarElemento(admin, datos = {}) {
const registro=prepararElementoPlaylist(datos);
const id = texto(datos._id, 80);
let guardado;
if (id) {
const actual = await wixData.get(COL.ELEMENTOS, id, OPC);
if (!actual) throw new Error('ELEMENTO_NO_ENCONTRADO');
    guardado = await wixData.update(COL.ELEMENTOS, { ...actual, ...registro, orden: actual.orden }, ESCRITURA);
  } else {
const ultimo = await wixData.query(COL.ELEMENTOS).eq('playlistId', registro.playlistId)
      .descending('orden').limit(1).find(OPC);
const orden = (Number(ultimo.items[0]?.orden) || 0) + 1;
    guardado = await wixData.insert(COL.ELEMENTOS, { ...registro, orden, registroElemento: `PLE-${Date.now()}` }, ESCRITURA);
  }
await registrar(admin, id ? 'ELEMENTO_EDITADO' : 'ELEMENTO_AGREGADO', '', registro.titulo);
return { ok: true, elemento: guardado };
}
export const tvdGuardarElemento = webMethod(Permissions.SiteMember, async (datos = {}) => op_tvdGuardarElemento(await exigirAdministrador(), datos));
async function op_tvdCambiarEstadoElemento(admin, id, activo) {
const actual = await wixData.get(COL.ELEMENTOS, texto(id, 80), OPC);
if (!actual) throw new Error('ELEMENTO_NO_ENCONTRADO');
const guardado = await wixData.update(COL.ELEMENTOS, { ...actual, activo: activo === true, fechaActualizacion: new Date() }, ESCRITURA);
await registrar(admin, activo === true ? 'ELEMENTO_ACTIVADO' : 'ELEMENTO_DESACTIVADO', '', actual.titulo);
return { ok: true, elemento: guardado };
}
export const tvdCambiarEstadoElemento = webMethod(Permissions.SiteMember, async (id, activo) => op_tvdCambiarEstadoElemento(await exigirAdministrador(), id, activo));
async function op_tvdEliminarElemento(admin, id) {
const actual = await wixData.get(COL.ELEMENTOS, texto(id, 80), OPC);
if (!actual) throw new Error('ELEMENTO_NO_ENCONTRADO');
await wixData.remove(COL.ELEMENTOS, actual._id, ESCRITURA);
await registrar(admin, 'ELEMENTO_ELIMINADO', '', actual.titulo);
return { ok: true, id: actual._id };
}
export const tvdEliminarElemento = webMethod(Permissions.SiteMember, async (id) => op_tvdEliminarElemento(await exigirAdministrador(), id));
/** Guarda el nuevo orden: recibe la lista de _id en el orden deseado. */
async function op_tvdReordenarElementos(admin, playlistId, ids = []) {
const pid = texto(playlistId, 80);
const actuales = await wixData.query(COL.ELEMENTOS).eq('playlistId', pid).limit(1000).find(OPC);
const porId = new Map(actuales.items.map((e) => [e._id, e]));
let orden = 1;
for (const id of (Array.isArray(ids) ? ids : [])) {
const e = porId.get(id);
if (!e) continue;
if (Number(e.orden) !== orden) {
await wixData.update(COL.ELEMENTOS, { ...e, orden, fechaActualizacion: new Date() }, ESCRITURA);
    }
    orden += 1;
  }
await registrar(admin, 'PLAYLIST_REORDENADA', '', pid);
return { ok: true };
}
export const tvdReordenarElementos = webMethod(Permissions.SiteMember, async (playlistId, ids = []) => op_tvdReordenarElementos(await exigirAdministrador(), playlistId, ids));
// ---------------------------------------------------------------- catálogo (sólo lectura)
export const tvdListarCatalogo = webMethod(Permissions.SiteMember, async () => {
await exigirAdministrador();
const r = await wixData.query('QRO_Catalogo').descending('idRegistro').limit(1000).find(OPC);
return {
    catalogo: r.items.map((c) => ({
      _id: c._id,
      idRegistro: Number(c.idRegistro) || 0,
      titulo: c.titulo || '',
      nombreVideo: c.nombreVideo || '',
      refContenido: c.refContenido || '',
      corte: c.corte || '',
      duracion: c.duracion || '',
      duracionSegundos: segundosDesdeTexto(c.duracion),
      fuentes: {
        youtube: c.urlYoutube || '',
        backblaze: c.urlBackblaze || '',
        drive: c.urlGoogleDrive || '',
        local: c.linkLocal || ''
      }
    }))
  };
});
// ---------------------------------------------------------------- salidas Facebook / YouTube
export const tvdListarSalidas = webMethod(Permissions.SiteMember, async () => {
await exigirAdministrador();
const salidas = [];
for (const destino of Object.keys(DESTINOS)) {
const s = await evaluarTermino(await obtenerSalida(destino));
    salidas.push({ ...resumenSalida(destino, s), clave: s?.secretoClave || '' });
  }
return { salidas, ahora: new Date() };
});
/** Configuración: canal de origen, URL, clave (vacía = conservar) y tope de seguridad. */
export const tvdGuardarSalida = webMethod(Permissions.SiteMember, async (destino, datos = {}) => {
const admin = await exigirAdministrador();
const d = normalizarDestino(destino);
const actual = await obtenerSalida(d);
const url = texto(datos.rtmpsUrl, 1500);
const clave = texto(datos.clave, 1500);
const canalId = normalizarCodigo(datos.canalId) || 'CH01';
if (!/^rtmps?:\/\//i.test(url)) throw new Error('RTMPS_URL_INVALIDA');
if (!clave && !actual?.secretoClave) throw new Error('RTMPS_KEY_REQUERIDA');
const canal = await wixData.query(COL.CANALES).eq('codigo', canalId).eq('tipo', 'VPS').limit(1).find(OPC);
if (!canal.items.length) throw new Error('CANAL_NO_VPS');
if (actual?.activa && (actual.canalId !== canalId || actual.rtmpsUrl !== url || (clave && clave !== actual.secretoClave))) {
throw new Error('SALIDA_ACTIVA');
  }
const topeSeg = Math.max(0, Math.floor(Number(datos.topeSeg) || 0));
await guardarRegistro(d, {
    canalId,
    rtmpsUrl: url,
    ...(clave ? { secretoClave: clave } : {}),
    topeSeg
  });
await registrar(admin, 'SALIDA_CONFIGURADA', canalId, `${DESTINOS[d].nombre} · ${url}`);
return resumenSalida(d, await obtenerSalida(d));
});
/**
 * Iniciar: modo MANUAL, TIEMPO ({ duracionSeg } o { horaFin }) o CONTENIDO ({ filaId }).
 */
export const tvdIniciarSalida = webMethod(Permissions.SiteMember, async (destino, opciones = {}) => {
const admin = await exigirAdministrador();
const d = normalizarDestino(destino);
const s = await obtenerSalida(d);
if (!s?.rtmpsUrl || !s?.secretoClave) throw new Error('SALIDA_NO_CONFIGURADA');
const modo = MODOS.includes(texto(opciones.modo, 20).toUpperCase()) ? texto(opciones.modo, 20).toUpperCase() : 'MANUAL';
const ahora = new Date();
const cambios = {
    activa: true, modo, iniciadaEn: ahora, motivoFin: '', finalizadaEn: null,
    terminoEn: null, filaId: '', filaTitulo: '', filaVista: false,
    estadoVps: 'CONECTANDO', errorVps: '', desdeVps: ahora
  };
if (modo === 'TIEMPO') {
const dur = Math.floor(Number(opciones.duracionSeg) || 0);
const hora = opciones.horaFin ? new Date(opciones.horaFin) : null;
if (dur > 0) cambios.terminoEn = new Date(ahora.getTime() + dur * 1000);
else if (hora && !Number.isNaN(hora.getTime()) && hora > ahora) cambios.terminoEn = hora;
else throw new Error('TERMINO_INVALIDO');
  }
if (modo === 'CONTENIDO') {
const fila = await wixData.get(COL.PARRILLA, texto(opciones.filaId, 80), OPC);
if (!fila || fila.canalId !== s.canalId) throw new Error('FILA_NO_ENCONTRADA');
if (fila.publicado === false) throw new Error('FILA_INACTIVA');
    cambios.filaId = fila._id;
    cambios.filaTitulo = fila.titulo || '';
  }
await guardarRegistro(d, cambios);
await registrar(admin, 'SALIDA_INICIADA', s.canalId, `${DESTINOS[d].nombre} · ${modo}`);
return resumenSalida(d, await obtenerSalida(d));
});
export const tvdDetenerSalida = webMethod(Permissions.SiteMember, async (destino) => {
const admin = await exigirAdministrador();
const d = normalizarDestino(destino);
const s = await obtenerSalida(d);
if (!s) throw new Error('SALIDA_NO_CONFIGURADA');
await guardarRegistro(d, { activa: false, motivoFin: 'MANUAL', finalizadaEn: new Date() });
await registrar(admin, 'SALIDA_DETENIDA', s.canalId, DESTINOS[d].nombre);
return resumenSalida(d, await obtenerSalida(d));
});
// ---------------------------------------------------------------- Panel ADM EO: identidad SYS, autorización funcional TVD y vigencia comercial.
const EO_AUTH_READ = { suppressAuth:true, consistentRead:true };
function referenciaEO(v){return typeof v==='string'?v.trim():String(v?._id||v?.id||'').trim();}
async function miembroEOActual(){
 try{const m=await currentMember.getMember();return m?._id?m:null;}catch(_){return null;}
}
async function listarEOAuth(consulta){
 let pagina=await consulta.limit(100).find(EO_AUTH_READ);const items=[...pagina.items];
 while(pagina.hasNext()){pagina=await pagina.next();items.push(...pagina.items);}return items;
}
async function identidadesEO(memberId){
 const items=await listarEOAuth(wixData.query('SCaD_USR').eq('memberId',memberId));
 return new Map(items.filter(u=>u._id&&u.memberId===memberId).map(u=>[u._id,u]));
}
async function autorizarEO(eo,identidades){
 if(!eo?._id||eo.app!==APP_TVD||eo.activo!==true||!eo.codigoContexto)return null;
 const titularId=referenciaEO(eo.admPrincipal),sysId=referenciaEO(eo.admSys);
 const titular=identidades.get(titularId);
 if(titular){
  // El titular requiere su registro funcional; no se aceptan roles heredados de SCaD_USR.
  const r=await wixData.query('TVD_USR').eq('eo',eo._id).eq('usr',titularId).limit(2).find(EO_AUTH_READ);
  if(r.items.length!==1)return null;
  const u=r.items[0];
  if(referenciaEO(u.eo)!==eo._id||referenciaEO(u.usr)!==titularId||u.activo!==true||!Array.isArray(u.roles)||!u.roles.includes('USU')||!u.roles.includes('ADM'))return null;
  return {usr:titular,registro:u,rol:'ADM_PRINCIPAL'};
 }
 // Asistencia SYS: únicamente la referencia explícita asignada a esta EO; sin consumir cupo TVD.
 const asistencia=identidades.get(sysId);
 if(asistencia&&asistencia.activo===true)return {usr:asistencia,registro:null,rol:'ADM_SYS'};
 return null;
}
async function resolverEO(codigoEO,forzar=false){
 if(typeof codigoEO!=='string'||!/^EO\d{3,}$/.test(codigoEO))throw new Error('EO_REQUERIDA');
 const m=await miembroEOActual();if(!m)throw new Error('NO_LOGIN');
 const r=await wixData.query(COLECCION_EO).eq('app',APP_TVD).eq('codigoEO',codigoEO).eq('activo',true).limit(2).find(EO_AUTH_READ);
 if(r.items.length!==1)throw new Error('NO_AUTORIZADO_EO');
 const eo=r.items[0];
 if(eo.codigoEO!==codigoEO)throw new Error('NO_AUTORIZADO_EO');
 const acceso=await autorizarEO(eo,await identidadesEO(m._id));
 if(!acceso)throw new Error('NO_AUTORIZADO_EO');
 const vigente=await tvdVigenciaEO(eo,{forzar});
 // Revalidar la EO y el registro funcional después de la consulta comercial.
 const actual=await wixData.get(COLECCION_EO,eo._id,EO_AUTH_READ);
 if(!actual||actual.codigoEO!==codigoEO||actual.codigoContexto!==eo.codigoContexto||referenciaEO(actual.admPrincipal)!==referenciaEO(eo.admPrincipal))throw new Error('NO_AUTORIZADO_EO');
 const verificado=await autorizarEO(actual,await identidadesEO(m._id));
 if(!verificado||verificado.usr._id!==acceso.usr._id||verificado.rol!==acceso.rol)throw new Error('NO_AUTORIZADO_EO');
 const usr=verificado.usr;
 return {eo:actual,usr,vigente:vigente===true,rol:verificado.rol,admin:{memberId:m._id,nombre:usr.nombreVisible||usr.nombreCompleto||usr.nombre||'Administrador',enteOperador:actual.codigoContexto}};
}
export const tvdEOAcceso=webMethod(Permissions.Anyone,async(codigoEO='')=>{
 const m=await miembroEOActual();
 if(!m)return {estado:'NO_LOGIN',mensaje:'Inicia sesión para administrar tu canal.'};
 try{
  if(codigoEO===''){
   const alta=await wixData.query('TVD_Altas').eq('buyerMemberId',m._id).eq('tipo','ALTA').limit(2).find(EO_AUTH_READ);
   if(alta.items.length>1)throw new Error('ALTAS_DUPLICADAS');
   const pendiente=alta.items.some(a=>['PENDIENTE','LISTA'].includes(a.estado));
   const identidades=await identidadesEO(m._id);
   const opciones=[];
   if(identidades.size){
    const eos=await listarEOAuth(wixData.query(COLECCION_EO).eq('app',APP_TVD).eq('activo',true).ascending('codigoEO'));
    for(const e of eos){
     if(!identidades.has(referenciaEO(e.admPrincipal))&&!identidades.has(referenciaEO(e.admSys)))continue;
     if(await autorizarEO(e,identidades))opciones.push(e);
    }
   }
   if(pendiente||opciones.length===0){
    // Sólo el miembro autenticado puede aprovisionar su propia compra; no se reciben IDs del cliente.
    let resultado;
    try{resultado=await tvdProvisionarCompra({memberId:m._id,planId:'983d6ede-7678-4ac7-a367-1046de1308a6'});}
    catch(error){
     const motivo=error?.codigoTVD||error?.message;
     if(motivo==='PLAN_NO_VIGENTE_O_NO_VERIFICADO')return {estado:'SIN_PLAN',mensaje:'No se pudo confirmar un plan TV Digital vigente. Si ya contrataste, vuelve a comprobar.',planId:'983d6ede-7678-4ac7-a367-1046de1308a6'};
     if(motivo==='ALTA_TVD_EN_PROCESO')return {estado:'ERROR',mensaje:'Hay un alta en procesamiento. Vuelve a comprobar.'};
     if(['FORMULARIO_TVD_NO_DISPONIBLE','ORDEN_TVD_NO_VERIFICADA'].includes(motivo))return {estado:'ERROR',mensaje:'No se pudo recuperar el formulario de tu contratación. Si acabas de contratar, vuelve a comprobar. Si persiste, contacta a soporte.'};
     if(['FORMULARIO_TVD_INCOMPLETO','FORMULARIO_CAMPO_INVALIDO','IDENTIDAD_TVD_INCOMPLETA','IDENTIDAD_NO_CONGRUENTE','IDENTIDAD_DUPLICADA_REQUIERE_REVISION','CORREO_EN_OTRA_IDENTIDAD','MULTIPLES_ORDENES_TVD','IDENTIDAD_EO_INCOMPLETA'].includes(motivo))return {estado:'DENEGADO',mensaje:'Tu contratación requiere revisión de datos por administración. No se ha habilitado otra empresa.'};
     throw error;
    }
    if(!resultado?.ok||!['COMPLETA','YA_REGISTRADA'].includes(resultado.estado))return {estado:'DENEGADO',mensaje:'Tu empresa requiere revisión de administración. No se creó otra empresa.'};
    if(!/^EO\d{3,}$/.test(resultado.codigoEO||''))throw new Error('ALTA_NO_CONFIRMADA');
    codigoEO=resultado.codigoEO;
   }else{
   if(opciones.length>1)return {estado:'SELECCIONAR_EO',mensaje:'Selecciona la empresa que quieres administrar.',eos:opciones.map(e=>({codigoEO:e.codigoEO,nombre:e.nombreVisible||e.nombre}))};
   if(opciones.length!==1)return {estado:'DENEGADO',mensaje:'Tu cuenta no tiene una empresa disponible para administrar.'};
   codigoEO=opciones[0].codigoEO;
   }
  }
  const c=await resolverEO(codigoEO,true);
  return {estado:c.vigente?'AUTORIZADO':'SIN_PLAN',mensaje:c.vigente?'Acceso autorizado.':'La suscripción de tu empresa no está vigente.',eo:{codigoEO:c.eo.codigoEO,nombre:c.eo.nombreVisible||c.eo.nombre},planId:'983d6ede-7678-4ac7-a367-1046de1308a6'};
 }catch(e){console.warn('TVD EO acceso',e);return {estado:'DENEGADO',mensaje:'No se pudo autorizar la empresa solicitada.'};}
});
async function canalEO(c,codigo,editar=false){
 const r=await wixData.query(COL.CANALES).eq('codigo',normalizarCodigo(codigo)).limit(2).find(OPC);
 const canal=r.items[0];if(r.items.length!==1||!canal)throw new Error('CANAL_NO_AUTORIZADO');
 if(canal.tvdContratoCanal&&!await tvdCanalComercialDisponible(canal))throw new Error('CANAL_COMERCIAL_NO_VIGENTE');
 const propio=canal.enteOperador===c.eo.codigoContexto;
 if(!propio&&(editar||!Array.isArray(canal.eoCompartidas)||!canal.eoCompartidas.includes(c.eo.codigoContexto)))throw new Error('CANAL_NO_AUTORIZADO');
 return canal;
}
async function cambiarRecepcionCanal(codigoEO,codigo,accion){
 return serializarCanales(async()=>{
  const c=await resolverEO(codigoEO);if(!c.vigente)throw new Error('SUSCRIPCION_NO_VIGENTE');
  const canal=await canalEO(c,codigo);
  if(canal.enteOperador===c.eo.codigoContexto)throw new Error('SOLO_CANALES_DE_TERCEROS');
  const anterior=estadoRecepcionCanal(canal,c.eo);
  const transiciones={ACEPTAR:{DISPONIBLE:'HABILITADO',QUITADO:'HABILITADO'},HABILITAR:{INHABILITADO:'HABILITADO'},INHABILITAR:{HABILITADO:'INHABILITADO'},RECHAZAR:{DISPONIBLE:'RECHAZADO',QUITADO:'RECHAZADO',HABILITADO:'RECHAZADO',INHABILITADO:'RECHAZADO'},QUITAR:{HABILITADO:'QUITADO',INHABILITADO:'QUITADO'},PERMITIR:{RECHAZADO:'QUITADO'}};
  const estado=transiciones[accion]?.[anterior];if(!estado)throw new Error('ACCION_DE_RECEPCION_NO_VALIDA');
  const registros=(Array.isArray(c.eo.tvdRecepcionCanales)?c.eo.tvdRecepcionCanales:[]).filter(x=>x.canalId!==canal._id);
  registros.push({canalId:canal._id,propietario:canal.enteOperador,estado,fecha:new Date().toISOString()});
  await wixData.update(COLECCION_EO,{...c.eo,tvdRecepcionCanales:registros},ESCRITURA);
  return {ok:true,codigo:canal.codigo,estadoRecepcion:estado};
 });
}
// Gestión EO: solo nombre y distribución; no modifica CH, titular, tipo ni insignia.
function estadoGestionCanal(c){
 const d=configuracionDistribucion(c);
 return {nombre:c.nombre||'',enteOperador:d.enteOperador,eoCompartidas:d.eoCompartidas,publicarHub:d.publicarHub};
}
async function destinosCanalEO(c,codigo){
 const canal=await canalEO(c,codigo,true);
 const eos=await listarCompleto(wixData.query(COLECCION_EO).eq('app',APP_TVD).eq('activo',true).ascending('codigoEO'));
 const disponibles=eos.filter(e=>e.codigoContexto&&e.codigoContexto!==c.eo.codigoContexto);
 const insignias=await listarCompleto(wixData.query(COL.CANALES).eq('esInsigniaEO',true));
 const identidadDestino=e=>{
  const propios=insignias.filter(x=>x.enteOperador===e.codigoContexto);
  const insignia=propios.length===1?propios[0]:null;
  return {canalNombre:insignia?texto(insignia.nombre||insignia.codigo,120):'',logotipoUrl:insignia?urlLogotipoCanal(insignia.logotipo)||'':''};
 };
 const vistos=new Set();
 /** @type {Array<{codigoEO:string,codigoContexto:string,nombre:string,disponible:boolean,canalNombre?:string,logotipoUrl?:string}>} */
 const destinos=disponibles.filter(e=>{if(vistos.has(e.codigoContexto))return false;vistos.add(e.codigoContexto);return true;})
  .map(e=>({codigoEO:e.codigoEO,codigoContexto:e.codigoContexto,nombre:texto(e.nombreVisible||e.nombre||e.codigoEO,120),...identidadDestino(e),disponible:true}));
 for(const contexto of configuracionDistribucion(canal).eoCompartidas){
  if(contexto===c.eo.codigoContexto||vistos.has(contexto))continue;
  destinos.push({codigoEO:contexto.split('-')[0],codigoContexto:contexto,nombre:'Cuenta no disponible',disponible:false});
 }
 return {codigo:canal.codigo,estadoAnterior:estadoGestionCanal(canal),destinos};
}
async function guardarGestionCanalEO(codigoEO,codigo,datos){
 return serializarCanales(async()=>{
  const c=await resolverEO(codigoEO);if(!c.vigente)throw new Error('SUSCRIPCION_NO_VIGENTE');
  const autorizado=await canalEO(c,codigo,true);
  const actual=await wixData.get(COL.CANALES,autorizado._id,CUPO_READ);
  if(!actual||actual.codigo!==autorizado.codigo||actual.enteOperador!==c.eo.codigoContexto)throw new Error('CANAL_NO_AUTORIZADO');
  const d=datosEO(datos),anterior=d.estadoAnterior;
  const normalizarEstado=v=>{
   if(!v||typeof v.nombre!=='string'||typeof v.enteOperador!=='string'||typeof v.publicarHub!=='boolean'||!Array.isArray(v.eoCompartidas)||v.eoCompartidas.some(x=>typeof x!=='string'))throw new Error('DATOS_INVALIDOS');
   return {nombre:v.nombre,enteOperador:v.enteOperador,eoCompartidas:[...new Set(v.eoCompartidas)].sort(),publicarHub:v.publicarHub};
  };
  if(JSON.stringify(estadoGestionCanal(actual))!==JSON.stringify(normalizarEstado(anterior)))throw new Error('El canal cambió. Cierra la gestión y vuelve a abrirla antes de guardar.');
  if(typeof d.nombre!=='string'||!d.nombre.trim()||d.nombre.trim().length>80||/[\x00-\x1f\x7f]/.test(d.nombre))throw new Error('Escribe un nombre de canal de 1 a 80 caracteres.');
  if(typeof d.publicarHub!=='boolean'||!Array.isArray(d.eoCompartidas)||d.eoCompartidas.length>1000||d.eoCompartidas.some(x=>typeof x!=='string'||!x.trim()||x.length>200))throw new Error('DATOS_INVALIDOS');
  const compartidas=[...new Set(d.eoCompartidas.map(x=>x.trim()))].filter(x=>x!==c.eo.codigoContexto).sort();
  const eos=await listarCompleto(wixData.query(COLECCION_EO).eq('app',APP_TVD).eq('activo',true));
  const disponibles=new Set(eos.map(e=>e.codigoContexto).filter(Boolean));
  for(const destino of compartidas)if(!disponibles.has(destino)&&!estadoGestionCanal(actual).eoCompartidas.includes(destino))throw new Error('La cuenta destinataria ya no está disponible. Vuelve a abrir la gestión.');
  const cambios={nombre:d.nombre.trim(),publicarHub:d.publicarHub,eoCompartidas:compartidas};
  const resultado=await wixData.update(COL.CANALES,{...actual,...cambios},ESCRITURA);
  await registrar(c.admin,'CANAL_GESTION_EO',actual.codigo,JSON.stringify({anterior:estadoGestionCanal(actual),nueva:estadoGestionCanal(resultado)}));
  return {ok:true,codigo:resultado.codigo,estadoAnterior:estadoGestionCanal(resultado)};
 });
}
async function playlistEO(c,id){
 const p=await wixData.get(COL.PLAYLISTS,texto(id,80),OPC);
 if(!p||p.enteOperador!==c.eo.codigoContexto)throw new Error('PLAYLIST_NO_AUTORIZADA');return p;
}
async function elementoEO(c,id){const e=await wixData.get(COL.ELEMENTOS,texto(id,80),OPC);if(!e)throw new Error('ELEMENTO_NO_ENCONTRADO');await playlistEO(c,e.playlistId);return e;}
async function vincularPlaylistYoutubeEO(c,datos){
 const p=await playlistEO(c,datos.playlistId);
 const id=referenciaYoutubeEO(datos.referenciaVideo||datos.url,true);
 const url='https://www.youtube.com/playlist?list='+id;
 const videos=await consultarPlaylistYoutubeEO(url);
 const duracionSegundos=videos.reduce((t,v)=>t+v.duracionSegundos,0);
 if(datos.soloConsultar===true)return {ok:true,videos,total:videos.length,duracionSegundos};
 if(datos._id)await elementoEO(c,datos._id);
 const r=await op_tvdGuardarElemento(c.admin,{...datos,playlistId:p._id,titulo:texto(datos.titulo,180)||'Playlist de YouTube',tipoFuente:'YOUTUBE_PLAYLIST',referenciaVideo:url,duracionSegundos});
 return {...r,vinculada:true};
}
async function resumenElementosEO(items){
 return Promise.all(items.map(async e=>{
  const fila={_id:e._id,playlistId:e.playlistId,titulo:e.titulo,descripcion:e.descripcion,tipoFuente:e.tipoFuente,referenciaVideo:e.referenciaVideo,duracionSegundos:e.duracionSegundos,activo:e.activo,orden:e.orden};
  if(e.tipoFuente==='YOUTUBE_PLAYLIST'){
   try{const videos=await consultarPlaylistYoutubeEO(e.referenciaVideo);fila.duracionSegundos=videos.reduce((t,v)=>t+v.duracionSegundos,0);fila.videosVinculados=videos.length;fila.videos=videos.map(v=>({titulo:v.titulo,duracion:v.duracionSegundos}));}
   catch(error){fila.errorFuente='No disponible en YouTube';}
  }
  return fila;
 }));
}
function validarOrdenCompleto(actuales,ids){
 if(!Array.isArray(ids)||ids.length!==actuales.length||new Set(ids).size!==ids.length||ids.some(id=>typeof id!=='string'||!actuales.some(x=>x._id===id)))throw new Error('El contenido cambió. Actualiza la lista antes de reordenar.');
}
function horariosElementosEO(items,origen,ahora=new Date()){
 const t0=new Date(origen||ORIGEN_CICLO),total=items.reduce((s,x)=>s+(x.activo!==false&&!x.errorFuente?Number(x.duracionSegundos)||0:0),0);
 let t=t0.getTime();if(total>0)t+=Math.max(0,Math.floor((ahora.getTime()-t)/(total*1000)))*total*1000;
 return items.map(x=>{const dur=x.activo!==false&&!x.errorFuente?Number(x.duracionSegundos)||0:0;const inicio=dur>0?new Date(t):null;t+=dur*1000;return {...x,inicio};});
}
async function reordenarProgramacionEO(codigoEO,metodo,recurso,ids){
 return serializarCanales(async()=>{
  const c=await resolverEO(codigoEO);if(!c.vigente)throw new Error('SUSCRIPCION_NO_VIGENTE');
  if(metodo==='reordenarFilas'){
   const canal=await canalEO(c,recurso,true);exigirParrillaEditable(canal);const actuales=await filasOrdenadas(canal.codigo);validarOrdenCompleto(actuales,ids);
   if(JSON.stringify(actuales.map(x=>x._id))===JSON.stringify(ids))return {ok:true};
   await op_tvdReordenarFilas(c.admin,canal.codigo,ids);
   const primera=(await calcularLineaDeTiempo(canal.codigo)).filas.find(x=>x.activa&&x.reproducible);
   await guardarEstado(canal.codigo,{anclaEntradaId:primera?._id||'',anclaDesde:new Date(),manualEntradaId:'',manualDesde:null},c.admin);
  }else{
   const p=await playlistEO(c,recurso),actuales=await listarCompleto(wixData.query(COL.ELEMENTOS).eq('playlistId',p._id).ascending('orden'));
   validarOrdenCompleto(actuales,ids);if(JSON.stringify(actuales.map(x=>x._id))===JSON.stringify(ids))return {ok:true};
   await op_tvdReordenarElementos(c.admin,p._id,ids);
   const vinculados=await listarCompleto(wixData.query(COL.CANALES).eq('enteOperador',c.eo.codigoContexto).eq('tipo','VIRTUAL').eq('playlistInterna',p._id));
   const ahora=new Date();for(const canal of vinculados)await guardarEstado(canal.codigo,{anclaDesde:ahora,anclaEntradaId:'',manualEntradaId:'',manualDesde:null},c.admin);
   const digitales=await listarCompleto(wixData.query(COL.CANALES).eq('enteOperador',c.eo.codigoContexto).eq('tipo','VPS'));
   for(const canal of digitales){
    const filas=await filasOrdenadas(canal.codigo);
    if(!filas.some(f=>f.tipoContenido==='PLAYLIST'&&(f.contenidoId===p._id||p.registroPlaylist&&f.contenidoId===p.registroPlaylist)))continue;
    const primera=(await calcularLineaDeTiempo(canal.codigo)).filas.find(x=>x.activa&&x.reproducible);
    await guardarEstado(canal.codigo,{anclaDesde:ahora,anclaEntradaId:primera?._id||'',manualEntradaId:'',manualDesde:null},c.admin);
   }
  }
  return {ok:true};
 });
}
// La fuente directa se conserva hasta que el titular habilite expresamente la edición.
function fuenteDirectaVirtual(canal){return canal.tipo==='VIRTUAL'&&!!(canal.playlistInterna||canal.playlistYoutube);}
function exigirParrillaEditable(canal){if(fuenteDirectaVirtual(canal))throw new Error('Primero habilita Editar parrilla para conservar la fuente actual.');}
async function habilitarParrillaVirtual(c,codigo){
 return serializarCanales(async()=>{
  const vigente=await resolverEO(c.eo.codigoEO,true);if(!vigente.vigente)throw new Error('SUSCRIPCION_NO_VIGENTE');
  const canal=await canalEO(vigente,codigo,true);
  if(canal.tipo!=='VIRTUAL')throw new Error('CANAL_NO_VIRTUAL');
  if(!fuenteDirectaVirtual(canal))return {ok:true};
  const id=canal._id+'-fuente',filas=await filasOrdenadas(canal.codigo);
  if(filas.some(f=>f._id!==id)||filas.length>1)throw new Error('Este canal tiene filas históricas además de su fuente vigente. Solicita revisión antes de habilitar la edición. No se ha modificado la programación.');
  const fila={_id:id,canalId:canal.codigo,orden:1,tipoContenido:'URL',titulo:'Playlist de YouTube · '+canal.nombre,descripcion:'',publicado:true,contenidoId:'',catalogoId:'',url:'',tipoFuente:'YOUTUBE_PLAYLIST',duracionSegundos:0};
  if(canal.playlistInterna){
   const pid=await resolverPlaylistId(referenciaEO(canal.playlistInterna));if(!pid)throw new Error('PLAYLIST_ASIGNADA_NO_ENCONTRADA');
   const p=await wixData.get(COL.PLAYLISTS,pid,EO_AUTH_READ);
   fila.tipoContenido='PLAYLIST';fila.tipoFuente='';fila.contenidoId=pid;fila.titulo=p.nombre||'Playlist del canal';
   fila.duracionSegundos=await duracionPlaylistActiva(pid);
  }else{
   const valor=String(canal.playlistYoutube).trim(),pid=/^[A-Za-z0-9_-]{10,120}$/.test(valor)?valor:referenciaYoutubeEO(valor,true);
   fila.url='https://www.youtube.com/playlist?list='+pid;
   fila.duracionSegundos=(await consultarPlaylistYoutubeEO(fila.url)).reduce((t,v)=>t+v.duracionSegundos,0);
  }
  if(!fila.duracionSegundos)throw new Error('La fuente actual no tiene duración disponible. No se ha modificado la programación.');
  const verificar=f=>f&&f._id===id&&f.canalId===fila.canalId&&f.tipoContenido===fila.tipoContenido&&(f.tipoFuente||'')===fila.tipoFuente&&referenciaEO(f.contenidoId)===fila.contenidoId&&(f.url||'')===fila.url&&f.publicado===true&&f.orden===1;
  let previa=filas[0];
  if(!previa){try{previa=await wixData.insert(COL.PARRILLA,fila,ESCRITURA);}catch(e){const q=await wixData.query(COL.PARRILLA).eq('_id',id).limit(1).find(EO_AUTH_READ);previa=q.items[0];if(!previa)throw e;}}
  if(!verificar(previa))throw new Error('FUENTE_PARRILLA_REQUIERE_REVISION');
  const actual=await canalEO(vigente,canal.codigo,true);
  if(!fuenteDirectaVirtual(actual))return {ok:true};
  if(actual.playlistInterna!==canal.playlistInterna||actual.playlistYoutube!==canal.playlistYoutube)throw new Error('La fuente del canal cambió. No se ha sustituido.');
  const final=await filasOrdenadas(canal.codigo);if(final.length!==1||!verificar(final[0]))throw new Error('PARRILLA_REQUIERE_REVISION');
  // No reiniciar el reloj: la parrilla conserva la misma fuente y ancla temporal.
  await wixData.update(COL.CANALES,{...actual,playlistInterna:'',playlistYoutube:''},ESCRITURA);
  await registrar(vigente.admin,'PARRILLA_EDICION_HABILITADA',canal.codigo,fila.titulo);
  return {ok:true};
 });
}
function datosEO(v){if(!v||typeof v!=='object'||Array.isArray(v))throw new Error('DATOS_INVALIDOS');return {...v};}
// Credencial de la cuenta de almacenamiento de SCaD, registrada en SYS.
// Las carpetas de canal se crean dentro de VPS_TV_Digital.
const TVD_DRIVE_SCAD = {
  conexionId: '8a126ef6-271a-46c4-9345-9719c3e1394e',
  cuenta: 'gestor.isp@gmail.com',
  carpetaRaizId: '1kz8qPB3n2by7BnA_ScBFhyFibvPDD20T'
};

async function estadoDriveScadTvd() {
  const conexion = await sysDriveEstado(TVD_DRIVE_SCAD.conexionId);
  const conectado = conexion.conectado &&
    String(conexion.cuentaEmail ?? '').trim().toLowerCase() === TVD_DRIVE_SCAD.cuenta;
  return { conectado, estado: conectado ? 'CONECTADO' : 'NO_DISPONIBLE' };
}

const gestionDriveTvd = crearGestionCargaDrive({
  crearId: tvdDriveId,
  drive: {
    estado: estadoDriveScadTvd,
    carpeta: async (_eoId, nombre, padre) => {
      if (!(await estadoDriveScadTvd()).conectado) throw new Error('La carga de videos no está disponible en este momento.');
      return sysDriveAsegurarCarpeta(TVD_DRIVE_SCAD.conexionId, nombre, padre || TVD_DRIVE_SCAD.carpetaRaizId);
    },
    iniciar: async datos => {
      if (!(await estadoDriveScadTvd()).conectado) throw new Error('La carga de videos no está disponible en este momento.');
      return sysDriveCrearSesionCarga({ ...datos, eoId: TVD_DRIVE_SCAD.conexionId });
    },
    info: async (_eoId, driveId) => {
      if (!(await estadoDriveScadTvd()).conectado) throw new Error('La carga de videos no está disponible en este momento.');
      return sysDriveInfoArchivo(TVD_DRIVE_SCAD.conexionId, driveId);
    }
  },
  cargas: {
    insertar: carga => wixData.insert('TVD_CargasDrive', carga, ESCRITURA),
    obtener: async id => (await wixData.query('TVD_CargasDrive').eq('_id', id)
      .limit(1).find({ ...OPC, consistentRead: true })).items[0] ?? null,
    ultimoConsecutivo: async canal => {
      const { items } = await wixData.query('TVD_CargasDrive').eq('canal', canal)
        .ne('estado', 'NUMERO_RESERVADO').gt('consecutivo', 0).descending('consecutivo')
        .limit(1).find({ ...OPC, consistentRead: true });
      return items[0]?.consecutivo ?? 0;
    },
    guardar: carga => wixData.update('TVD_CargasDrive', carga, ESCRITURA)
  }
});

export const tvdEOEjecutar=webMethod(Permissions.SiteMember,async(/** @type {{codigoEO?:string,metodo?:string,args?:any[]}} */ {codigoEO,metodo,args=[]}={})=>{
 const permitidos=['rtmpsCompraEstado','rtmpsCompraPreparar','rtmpsCompraVincular','rtmpsEstado','canalesCompraEstado','canalesCompraPreparar','superposicionesCompraEstado','superposicionesCompraPreparar','superposicionesEstado','superposicionesGuardar','superposicionesAplicar','driveEstado','driveIniciarCarga','driveConfirmarCarga','programacionCompraEstado','programacionEstado','programacionGuardar','programacionCompraPreparar','programacionCompraVincular','audienciaEstado','audienciaCompraPreparar','audienciaCompraVincular','catalogoEstado','catalogoCompraPreparar','catalogoCompraVincular','catalogoYTIniciar','catalogoYTCompletar','catalogoYTDesconectar','catalogoExplorar','catalogoImportar','catalogoActualizar','catalogoEliminar','catalogoEnviar','destinosCanal','guardarGestionCanal','registrarAudiencia','recepcionCanal','guardarLogotipo','audiencia','asignarPlaylistCanal','monitor','canales','parrilla','playlists','elementos','catalogo','guardarFila','guardarParrillaBorrador','reordenarFilas','cambiarActiva','eliminarFila','transmitirAhora','guardarPlaylist','eliminarPlaylist','guardarElemento','cambiarEstadoElemento','eliminarElemento','reordenarElementos'];
 if(!permitidos.includes(metodo)||!Array.isArray(args)||args.length>3)throw new Error('METODO_NO_PERMITIDO');
 const c=await resolverEO(codigoEO);if(!c.vigente)throw new Error('SUSCRIPCION_NO_VIGENTE');
 const contexto=c.eo.codigoContexto;
 if(metodo.startsWith('rtmps'))return rtmpsEjecutar(c,metodo,args);
 if(metodo==='canalesCompraEstado')return tvdCanalesCompraEstado(c);
 if(metodo==='canalesCompraPreparar'){try{return {...await tvdPrepararCompraCanal(c,typeof args[0]==='string'?args[0]:''),ok:true};}catch(e){console.warn('TVD Canales compra',e?.message);return {ok:false,codigo:e?.codigoTVD||'CANALES_COMPRA_NO_VERIFICADA'};}}
 if(metodo.startsWith('superposiciones'))return ejecutarSuperposiciones(c,metodo,args[0]);
 if (['driveEstado', 'driveIniciarCarga', 'driveConfirmarCarga'].includes(metodo)) {
   const canal = await canalEO(c, args[0], true);
   if (metodo === 'driveEstado') {
     const estado = await gestionDriveTvd.estado(c, canal);
     if (args[1] !== 'videos') return estado;
     const filas = await listarCompleto(wixData.query('TVD_CargasDrive')
       .eq('eoId', c.eo._id).eq('canal', canal.codigo).eq('estado', 'EN_VALIDACION')
       .descending('_createdDate'));
     if (!estado.conectado) throw new Error('El almacenamiento del canal no está disponible.');
     const idsParrilla = [...new Set(filas.filter(fila => fila.driveId && fila.carpetaId).map(fila => fila.carpetaId))];
     const rutasValidas = await Promise.all(idsParrilla.map(async id => {
       const leer = async carpetaId => {
         try { return await sysDriveInfoArchivo(TVD_DRIVE_SCAD.conexionId, carpetaId); }
         catch (error) {
           if (error?.status === 404 || /\(404\)/.test(String(error?.message))) return null;
           throw error;
         }
       };
       const parrilla = await leer(id);
       if (parrilla?.name !== 'Parrilla' || parrilla.parents?.length !== 1) return '';
       const carpetaCanal = await leer(parrilla.parents[0]);
       return carpetaCanal?.name === 'tvd_' + canal.codigo &&
         carpetaCanal.parents?.includes(TVD_DRIVE_SCAD.carpetaRaizId) ? id : '';
     }));
     const permitidas = new Set(rutasValidas.filter(Boolean));
     const vistos = new Set();
     const videos = [];
     for (const fila of filas) {
       if (!fila.driveId || !permitidas.has(fila.carpetaId) || vistos.has(fila.driveId)) continue;
       vistos.add(fila.driveId);
       videos.push({
         id: fila._id, programa: fila.programa, tituloEmision: fila.tituloEmision,
         resena: fila.resena, duracionSegundos: fila.duracionSegundos || 0
       });
     }
     return { videos };
   }
   if (metodo === 'driveIniciarCarga') return gestionDriveTvd.iniciar(c, canal, args[1]);
   return gestionDriveTvd.confirmar(c, canal, args[1], args[2]);
 }
 if(metodo==='programacionEstado')return leerProgramacion(c,args[0]);
 if(metodo==='programacionGuardar')return guardarProgramacion(c,args[0],args[1]);
 if(metodo==='programacionCompraEstado')return recuperarCompraProgramacion(c);
 if(metodo==='programacionCompraPreparar')return prepararCompraProgramacion(c);
 if(metodo==='programacionCompraVincular')return vincularCompraProgramacion(c,args[0]);
 if(metodo==='audienciaEstado')return audRecuperarCompra(c);
 if(metodo==='audienciaCompraPreparar')return audPrepararCompra(c);
 if(metodo==='audienciaCompraVincular')return audVincular(c,datosEO(args[0]));
 if(metodo==='catalogo'||metodo.startsWith('catalogo'))return catEjecutar(c,metodo,args[0]||{});
 if(metodo==='destinosCanal')return destinosCanalEO(c,args[0]);
 if(metodo==='guardarGestionCanal')return guardarGestionCanalEO(codigoEO,args[0],args[1]);
 if(metodo==='reordenarFilas'||metodo==='reordenarElementos')return reordenarProgramacionEO(codigoEO,metodo,args[0],args[1]);
 if(metodo==='recepcionCanal')return cambiarRecepcionCanal(codigoEO,args[0],args[1]);
 if(metodo==='guardarLogotipo'){
  const canal=await canalEO(c,args[0],true),d=datosEO(args[1]);
  let logotipo='';
  if(d.quitar!==true){
   if(typeof d.base64!=='string'||!d.base64.length||d.base64.length>280000||d.base64.length%4!==0||!(/^[A-Za-z0-9+/]+={0,2}$/).test(d.base64))throw new Error('Imagen no válida o demasiado grande.');
   const buffer=Buffer.from(d.base64,'base64');
   if(buffer.length>210000||buffer.length<24||buffer.subarray(0,8).toString('hex')!=='89504e470d0a1a0a'||buffer.subarray(12,16).toString()!=='IHDR')throw new Error('El logotipo debe ser una imagen PNG válida.');
   const ancho=buffer.readUInt32BE(16),alto=buffer.readUInt32BE(20);
   if(!ancho||!alto||ancho>384||alto>384)throw new Error('Dimensiones de logotipo inválidas.');
   // Carpeta global existente: Cargas de visitante / Canales.
   // ID: 97e512335c92490e9e2ae5c2ef320317. La API Velo resuelve su ruta.
   const archivo=await mediaManager.upload('/Canales',buffer,c.eo.codigoEO+'_'+canal.codigo+'_'+Date.now()+'.png',{
    mediaOptions:{mimeType:'image/png',mediaType:'image'},
    metadataOptions:{isPrivate:false,isVisitorUpload:true}
   });
   logotipo=archivo.fileUrl;
   if(!urlLogotipoCanal(logotipo))throw new Error('No se pudo recuperar la imagen cargada.');
  }
  // Revalidar permisos y leer el registro actual después de la carga.
  const vigente=await resolverEO(codigoEO);if(!vigente.vigente)throw new Error('SUSCRIPCION_NO_VIGENTE');
  const actual=await canalEO(vigente,canal.codigo,true);
  await wixData.update(COL.CANALES,{...actual,logotipo},ESCRITURA);
  await registrar(vigente.admin,d.quitar===true?'LOGOTIPO_RETIRADO':'LOGOTIPO_GUARDADO',actual.codigo,'');
  return {ok:true,logotipo,logotipoUrl:urlLogotipoCanal(logotipo)};
 }
 if(metodo==='registrarAudiencia'){
  const d=datosEO(args[0]);await canalEO(c,d.canalId);
  return tvdRegistrarAudienciaPanel(d,c.eo.codigoEO);
 }
 if(metodo==='audiencia'){
  if(!(await audAcceso(c)).habilitado)throw new Error('AUDIENCIA_SUSCRIPCION_NO_VIGENTE');
  if(args[0]){const canal=await canalEO(c,args[0],true);return tvdResumenAudienciaCanal(canal.codigo);}
  return tvdResumenAudienciaEO(c.eo.codigoEO);
 }
 if(metodo==='asignarPlaylistCanal'){
  const canal=await canalEO(c,args[0],true);if(canal.tipo!=='VIRTUAL')throw new Error('CANAL_NO_VIRTUAL');
  if(!fuenteDirectaVirtual(canal)&&(await filasOrdenadas(canal.codigo)).length)throw new Error('Edita la programación desde la parrilla del canal.');
  const p=await playlistEO(c,args[1]);if((await duracionPlaylistActiva(p._id))<=0)throw new Error('PLAYLIST_SIN_DURACION');
  await wixData.update(COL.CANALES,{...canal,playlistInterna:p._id},ESCRITURA);await guardarEstado(canal.codigo,{anclaDesde:new Date(),anclaEntradaId:'',manualEntradaId:'',manualDesde:null},c.admin);await registrar(c.admin,'PLAYLIST_CANAL_ASIGNADA',canal.codigo,p.nombre);return {ok:true};
 }
 if(metodo==='monitor'){
  const canales=await listarCanalesPublicos({codigoContexto:contexto});
  const oferta=await tvdFiltrarOfertaPublica({canales,codigoContexto:contexto});
  let disponibles=oferta.canales;
  try{disponibles=await agregarDisponibilidadProgramacion(disponibles);}
  catch(error){console.warn('TVD: no se pudo verificar la disponibilidad de Programación en el monitor.');disponibles=oferta.canales.map(c=>({...c,programacionPublica:false}));}
  return {ahora:new Date(),canales:await agregarSuperposicionesPublicas(disponibles)};
 }
 if(metodo==='canales'){
  const all=await listarCompleto(wixData.query(COL.CANALES).ascending('orden'));
  return {canales:all.filter(x=>x.enteOperador===contexto||(Array.isArray(x.eoCompartidas)&&x.eoCompartidas.includes(contexto))).map(x=>({codigo:x.codigo,nombre:x.nombre,tipo:x.tipo,logotipo:x.logotipo||'',logotipoUrl:urlLogotipoCanal(x.logotipo),playlistInterna:x.playlistInterna||'',playlistYoutube:x.playlistYoutube||'',activo:x.activo,esInsigniaEO:x.enteOperador===contexto&&x.esInsigniaEO===true,soloLectura:x.enteOperador!==contexto,estadoRecepcion:x.enteOperador===contexto?'PROPIO':estadoRecepcionCanal(x,c.eo)}))};
 }
 if(metodo==='parrilla'){
  const canal=await canalEO(c,args[0]);
  if(!fuenteDirectaVirtual(canal)){
   const resultado=await op_tvdParrilla(c.admin,args[0]);
   if(canal.enteOperador!==contexto)return resultado;
   const [revision, estadoCanal]=await Promise.all([
    revisionesParrilla.leer(canal.codigo),
    canal.tipo==='VPS' ? obtenerEstadoCanal(canal.codigo) : null
   ]);
   const original=revision?.programada??await parrillaHeredada(canal.codigo);
   return {
    ...resultado, revisionParrilla:original.revision,
    ordenCorte:estadoCanal?.ordenCorte ?? null,
    estadoParrilla:canal.tipo==='VPS'?estadoParrillaVps(revision?.programada,estadoCanal,Date.now()):null,
    filasEdicion:revision ? (await obtenerFilasRevision(canal.codigo,'edicion',Date.now(),revision)).map(resumenFila) : resultado.filas,
    borradorPanel:canal.codigo==='CH02'&&canal.tipo==='VPS' ? await obtenerBorradorPanel(c,canal.codigo) : null,
    vigenciaParrilla:revision?.programada.desde ?? null
   };
  }
  // Lectura acotada a la fuente asignada al canal autorizado. No concede edición de recursos ajenos.
  const estado=await obtenerEstadoCanal(canal.codigo),origen=estado?.anclaDesde||ORIGEN_CICLO;
  const id=referenciaEO(canal.playlistInterna);
  if(id){
   const p=await wixData.get(COL.PLAYLISTS,id,OPC);
   if(!p)throw new Error('PLAYLIST_ASIGNADA_NO_ENCONTRADA');
   const items=await listarCompleto(wixData.query(COL.ELEMENTOS).eq('playlistId',id).ascending('orden'));
   return {ahora:new Date(),virtual:true,fuente:'INTERNA',playlistId:id,nombre:p.nombre||'Playlist del canal',editable:canal.enteOperador===contexto&&p.enteOperador===contexto,cicloOrigen:origen,elementos:horariosElementosEO(await resumenElementosEO(items),origen)};
  }
  const valor=texto(canal.playlistYoutube,1500);
  const youtubeId=/^[A-Za-z0-9_-]+$/.test(valor)?valor:(valor.match(/[?&]list=([A-Za-z0-9_-]+)/)||[])[1]||'';
  if(valor&&!youtubeId)throw new Error('PLAYLIST_YOUTUBE_INVALIDA');
  const videosYoutube=youtubeId?await consultarPlaylistYoutubeEO('https://www.youtube.com/playlist?list='+youtubeId):[];
  return {ahora:new Date(),virtual:true,fuente:youtubeId?'YOUTUBE':'VACIA',nombre:youtubeId?'Playlist de YouTube · '+canal.nombre:'Sin playlist asignada',url:youtubeId?'https://www.youtube.com/playlist?list='+youtubeId:'',editable:false,cicloOrigen:origen,elementos:youtubeId?horariosElementosEO([{_id:'youtube-'+canal.codigo,titulo:'Playlist de YouTube · '+canal.nombre,referenciaVideo:'https://www.youtube.com/playlist?list='+youtubeId,tipoFuente:'YOUTUBE_PLAYLIST',videos:videosYoutube.map(v=>({titulo:v.titulo,duracion:v.duracionSegundos})),duracionSegundos:videosYoutube.reduce((s,v)=>s+v.duracionSegundos,0),activo:true}],origen):[]};
 }
 if(metodo==='playlists'){
  const listas=await listarCompleto(wixData.query(COL.PLAYLISTS).eq('enteOperador',contexto).ascending('orden'));
  return {playlists:listas.map(p=>({_id:p._id,nombre:p.nombre,descripcion:p.descripcion,activa:p.activa,repetir:p.repetir}))};
 }
 if(metodo==='elementos'){
  await playlistEO(c,args[0]);const elementos=await listarCompleto(wixData.query(COL.ELEMENTOS).eq('playlistId',args[0]).ascending('orden'));
  return {elementos:await resumenElementosEO(elementos),revisionPlaylist:firmaElementosPlaylist(elementos)};
 }
 if(metodo==='catalogo'){
  const items=await listarCompleto(wixData.query(COL.CATALOGO).eq('enteOperador',contexto));
  return {catalogo:items.map(e=>({_id:e._id,titulo:e.nombreVideo||e.titulo,url:e.urlYoutube,duracion:e.duracion}))};
 }
 if(metodo==='guardarParrillaBorrador'){
  const d=datosEO(args[0]);
  return guardarParrillaDesdeEO(c,d);
 }
 if(metodo==='guardarFila'){
  const d=datosEO(args[0]);const canal=await canalEO(c,d.canalId,true);
  if(d.activarEdicionParrilla===true)return habilitarParrillaVirtual(c,canal.codigo);
  exigirParrillaEditable(canal);d.tipoContenido=texto(d.tipoContenido,40).toUpperCase();
  if(d.tipoContenido==='URL'&&d.tipoFuente!=='YOUTUBE_PLAYLIST'&&!d.catalogoId)d.url=referenciaYoutubeEO(d.url,false);
  if(d.tipoContenido==='PLAYLIST')await playlistEO(c,await resolverPlaylistId(d.contenidoId));
  if(d.catalogoId){const cat=await wixData.get(COL.CATALOGO,texto(d.catalogoId,80),OPC);if(!cat||cat.enteOperador!==contexto)throw new Error('CATALOGO_NO_AUTORIZADO');}
  return op_tvdGuardarFila(c.admin,d);
 }
 if(metodo==='transmitirAhora'){exigirParrillaEditable(await canalEO(c,args[0],true));return op_tvdTransmitirAhora(c.admin,...args);}
 if(metodo==='cambiarActiva'||metodo==='eliminarFila'){
  const fila=await wixData.get(COL.PARRILLA,texto(args[0],80),OPC);if(!fila)throw new Error('FILA_NO_ENCONTRADA');exigirParrillaEditable(await canalEO(c,fila.canalId,true));
  return metodo==='cambiarActiva'?op_tvdCambiarActiva(c.admin,...args):op_tvdEliminarFila(c.admin,...args);
 }
 if(metodo==='guardarPlaylist'){const d=datosEO(args[0]);if(d.borrador&&d._id)return guardarEdicionPlaylistEO(c,d);if(d.borrador)return guardarPlaylistCompletaEO(c,d);if(d._id)await playlistEO(c,d._id);return op_tvdGuardarPlaylist(c.admin,d);}
 if(metodo==='eliminarPlaylist'){await playlistEO(c,args[0]);return op_tvdEliminarPlaylist(c.admin,args[0]);}
 if(metodo==='guardarElemento'){
  const d=datosEO(args[0]);
  if(d.borradorNuevo===true && d.soloConsultar===true && d.origenContenido==='PLAYLIST_YOUTUBE'){
   const id=referenciaYoutubeEO(d.referenciaVideo||d.url,true);
   const videos=await consultarPlaylistYoutubeEO('https://www.youtube.com/playlist?list='+id);
   return {ok:true,videos,total:videos.length,duracionSegundos:videos.reduce((s,v)=>s+v.duracionSegundos,0)};
  }
  await playlistEO(c,d.playlistId);if(d._id)await elementoEO(c,d._id);
  if(d.origenContenido==='PLAYLIST_YOUTUBE'){try{return await vincularPlaylistYoutubeEO(c,d);}catch(error){console.warn('TVD vincular YouTube',error);return {ok:false,mensaje:error?.message||'No se pudo consultar YouTube.'};}}
  d.referenciaVideo=referenciaYoutubeEO(d.referenciaVideo||d.url,false);
  return op_tvdGuardarElemento(c.admin,d);
 }
 await elementoEO(c,args[0]);return metodo==='cambiarEstadoElemento'?op_tvdCambiarEstadoElemento(c.admin,...args):op_tvdEliminarElemento(c.admin,...args);
});

// v2.6.13 · Identidad HUB: sólo AdmPrincipal, sin altas ni aprovisionamiento.
export const tvdHubIdentidad=webMethod(Permissions.Anyone,async()=>{
 const m=await miembroEOActual();
 if(!m)return {sesion:false,identidad:null,cuentas:[]};
 const nombre=[m.contactDetails?.firstName,m.contactDetails?.lastName].filter(Boolean).join(' ')||m.profile?.nickname||'';
 const identidad={nombre,email:m.loginEmail||''};
 const identidades=await identidadesEO(m._id);
 if(!identidades.size)return {sesion:true,identidad,cuentas:[]};
 const eos=await listarEOAuth(wixData.query(COLECCION_EO).eq('app',APP_TVD).eq('activo',true).ascending('codigoEO'));
 const cuentas=[];
 for(const eo of eos){
  if(!identidades.has(referenciaEO(eo.admPrincipal)))continue;
  try{
   const c=await resolverEO(eo.codigoEO,true);
   if(c.rol!=='ADM_PRINCIPAL'||!c.vigente)continue;
   cuentas.push({codigoEO:c.eo.codigoEO,nombre:c.eo.nombreVisible||c.eo.nombre||c.eo.codigoEO,rol:'ADM_PRINCIPAL'});
  }catch(error){console.warn('TVD HUB · cuenta no autorizada',eo.codigoEO,error?.message);}
 }
 return {sesion:true,identidad,cuentas};
});

// Catálogo TVD · v1.0.0 · aislado de la operación de transmisión.
const CAT_PLAN='bb2f8433-6695-47c2-9e34-f922bf3da58f';
const CAT_COL='TVD_Catalogo',CAT_CONFIG='TVD_CatalogoConfig',CAT_SUS='TVD_CatalogoSuscripciones';
const CAT_CUPO=100,CAT_REDIRECT='https://www.scad.mx/panel-tvd-eo';
// Compatibilidad de las representaciones de órdenes de Pricing Plans en Velo.
/** @typedef {{_id?:string,id?:string,planId?:string,status?:string,startDate?:string|Date,endDate?:string|Date,_createdDate?:string|Date,createdDate?:string|Date,autoRenewCanceled?:boolean,buyer?:{memberId?:string}}} TVDOrdenPricing */
const catListOrders=elevate(catOrders.managementListOrders);
/** @param {string} memberId @param {string} planId @param {number} offset @returns {Promise<{orders?:TVDOrdenPricing[]}>} */
async function tvdConsultarOrdenesPricing(memberId,planId,offset){
 // El contrato vigente en producción admite FULL; se conserva exactamente la solicitud original.
 const opciones={buyerIds:[memberId],planIds:[planId],fieldSet:'FULL',limit:50,offset};
 return /** @type {{orders?:TVDOrdenPricing[]}} */ (await catListOrders(/** @type {Parameters<typeof catListOrders>[0]} */ (/** @type {unknown} */ (opciones))));
}
function catError(m){throw new Error(m);}
async function catGet(col,id){try{return await wixData.get(col,id,EO_AUTH_READ);}catch(e){if(/WDE0073|not found|does not exist/i.test(String(e?.message)))return null;throw e;}}
function catVideoId(v){const s=String(v||'');if(/^[A-Za-z0-9_-]{11}$/.test(s))return s;return new URL(referenciaYoutubeEO(s,false)).searchParams.get('v');}
function catFecha(v){const n=new Date(v).getTime();return Number.isFinite(n)?n:0;}
function catActiva(o){const ahora=Date.now();return o?.planId===CAT_PLAN&&o.status==='ACTIVE'&&(!o.startDate||catFecha(o.startDate)<=ahora)&&(!o.endDate||catFecha(o.endDate)>ahora);}
async function catOrdenes(memberId){
 /** @type {TVDOrdenPricing[]} */
 const out=[];for(let offset=0;offset<10000;offset+=50){const r=await tvdConsultarOrdenesPricing(memberId,CAT_PLAN,offset);if(!Array.isArray(r?.orders))catError('No se pudo verificar la suscripción.');out.push(...r.orders.filter(o=>o.buyer?.memberId===memberId&&o.planId===CAT_PLAN));if(r.orders.length<50)return out;}catError('No se pudo completar la consulta de suscripción.');
}
async function catAcceso(c){
 const enlaces=await listarEOAuth(wixData.query(CAT_SUS).eq('eoId',c.eo._id));/** @type {TVDOrdenPricing|null} */ let ultima=null;
 for(const comprador of [...new Set(enlaces.map(x=>x.buyerMemberId))]){for(const o of await catOrdenes(comprador)){if(enlaces.some(x=>x._id===(o._id||o.id))){ultima=o;if(catActiva(o))return {habilitado:true,contratado:true,estado:o.autoRenewCanceled?'Cancelación al finalizar vigencia':'Vigente',hasta:o.endDate||null};}}}
 return {habilitado:false,contratado:enlaces.length>0,estado:ultima?.status==='PAUSED'?'Suspendido':enlaces.length?'Sin vigencia':'Sin contratar',hasta:ultima?.endDate||null};
}
async function catExigir(c){const a=await catAcceso(c);if(!c.vigente||!a.habilitado)catError('El catálogo requiere una suscripción vigente.');return a;}
async function catItems(c){return listarEOAuth(wixData.query(CAT_COL).eq('eoId',c.eo._id).ascending('slot'));}
function catPublico(x){return {_id:x._id,titulo:x.titulo||'',videoId:x.videoId,url:'https://www.youtube.com/watch?v='+x.videoId,duracionSegundos:Number(x.duracionSegundos)||0,miniatura:x.miniatura||'',canal:x.canal||'',disponible:x.disponible===true,actualizadoEn:x.actualizadoEn||null,clasificacion:x.clasificacion||'',etiquetas:x.etiquetas||''};}
async function catEstado(c){const a=await catAcceso(c),config=await catGet(CAT_CONFIG,c.eo._id);return {...a,planId:CAT_PLAN,capacidad:CAT_CUPO,usados:await wixData.query(CAT_COL).eq('eoId',c.eo._id).count(EO_AUTH_READ),youtubeConectado:!!config?.youtubeToken,canalYoutube:config?.youtubeCanalNombre||'',canalYoutubeId:config?.youtubeCanalId||'',puedeComprar:c.rol==='ADM_PRINCIPAL'&&!a.habilitado};}
async function catGuardarConfig(c,cambios){const actual=await catGet(CAT_CONFIG,c.eo._id);return wixData.save(CAT_CONFIG,{...actual,_id:c.eo._id,eoId:c.eo._id,...cambios},ESCRITURA);}
async function catPrepararCompra(c){
 if(c.rol!=='ADM_PRINCIPAL')catError('Sólo el administrador principal puede contratar.');
 const a=await catAcceso(c);if(a.habilitado)catError('El catálogo ya está contratado.');
 const token=catCrypto.randomBytes(32).toString('hex');
 await catGuardarConfig(c,{compraMemberId:c.admin.memberId,compraToken:catCrypto.createHash('sha256').update(token).digest('hex'),compraDesde:new Date()});
 return {planId:CAT_PLAN,token};
}
async function catVincular(c,d){
 if(c.rol!=='ADM_PRINCIPAL'||typeof d.orderId!=='string'||!d.orderId)catError('No se pudo asociar la compra.');
 const config=await catGet(CAT_CONFIG,c.eo._id),prev=await catGet(CAT_SUS,d.orderId);
 if(prev){if(prev.eoId!==c.eo._id)catError('La suscripción ya pertenece a otra cuenta.');return catEstado(c);}
 const hash=catCrypto.createHash('sha256').update(String(d.token||'')).digest('hex');
 if(!config||config.compraMemberId!==c.admin.memberId||hash!==config.compraToken||Date.now()-catFecha(config.compraDesde)>86400000)catError('La sesión de compra venció. Reintenta desde Complementos.');
 const o=(await catOrdenes(c.admin.memberId)).find(x=>(x._id||x.id)===d.orderId);
 if(!o||!catActiva(o)||catFecha(o._createdDate||o.createdDate)<catFecha(config.compraDesde)-60000)catError('El pago aún no está confirmado. Pulsa Verificar compra en unos momentos.');
 try{await wixData.insert(CAT_SUS,{_id:d.orderId,eoId:c.eo._id,buyerMemberId:c.admin.memberId,planId:CAT_PLAN,vinculadoEn:new Date()},ESCRITURA);}catch(e){const link=await catGet(CAT_SUS,d.orderId);if(!link||link.eoId!==c.eo._id)catError('La suscripción ya pertenece a otra cuenta.');}
 await catGuardarConfig(c,{compraToken:'',compraMemberId:'',compraDesde:null});return catEstado(c);
}
async function catRecuperarCompra(c){
 const a=await catAcceso(c);if(a.habilitado)return catEstado(c);
 const cfg=await catGet(CAT_CONFIG,c.eo._id);if(!cfg?.compraToken||cfg.compraMemberId!==c.admin.memberId||Date.now()-catFecha(cfg.compraDesde)>86400000)return catEstado(c);
 // Una intención de compra sólo puede corresponder a una cuenta por comprador.
 const pendientes=await listarEOAuth(wixData.query(CAT_CONFIG).eq('compraMemberId',c.admin.memberId));
 if(pendientes.filter(x=>x.compraToken&&Date.now()-catFecha(x.compraDesde)<86400000).length!==1)return catEstado(c);
 const candidatos=[];for(const o of await catOrdenes(c.admin.memberId)){if(catActiva(o)&&catFecha(o._createdDate||o.createdDate)>=catFecha(cfg.compraDesde)-60000&&!await catGet(CAT_SUS,o._id||o.id))candidatos.push(o);}
 if(candidatos.length===1){const o=candidatos[0];try{await wixData.insert(CAT_SUS,{_id:o._id||o.id,eoId:c.eo._id,buyerMemberId:c.admin.memberId,planId:CAT_PLAN,vinculadoEn:new Date()},ESCRITURA);}catch(e){const link=await catGet(CAT_SUS,o._id||o.id);if(link?.eoId!==c.eo._id)throw e;}await catGuardarConfig(c,{compraToken:'',compraMemberId:'',compraDesde:null});}
 return catEstado(c);
}
async function catClave(){return catCrypto.createHash('sha256').update(await catGetSecret('GOOGLE_DRIVE_CIFRADO')).digest();}
async function catCifrar(v){const iv=catCrypto.randomBytes(12),cipher=catCrypto.createCipheriv('aes-256-gcm',await catClave(),iv);return [iv.toString('base64'),Buffer.concat([cipher.update(JSON.stringify(v),'utf8'),cipher.final()]).toString('base64'),cipher.getAuthTag().toString('base64')].join('.');}
async function catDescifrar(v){const [iv,data,tag]=String(v).split('.'),dec=catCrypto.createDecipheriv('aes-256-gcm',await catClave(),Buffer.from(iv,'base64'));dec.setAuthTag(Buffer.from(tag,'base64'));return JSON.parse(Buffer.concat([dec.update(Buffer.from(data,'base64')),dec.final()]).toString('utf8'));}
async function catGoogleToken(body){const r=await catFetch('https://oauth2.googleapis.com/token',{method:'post',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams(body).toString()});if(!r.ok)catError('No se pudo completar la conexión con YouTube. Vuelve a conectar la cuenta.');return r.json();}
async function catYTSolicitar(token,recurso,params){const url='https://www.googleapis.com/youtube/v3/'+recurso+'?'+new URLSearchParams(params).toString();const r=await catFetch(url,{headers:{Authorization:'Bearer '+token}});if(!r.ok)catError('YouTube no permitió consultar el contenido. Revisa la conexión o inténtalo más tarde.');return r.json();}
async function catYTToken(c){const cfg=await catGet(CAT_CONFIG,c.eo._id);if(!cfg?.youtubeToken)catError('Conecta tu cuenta de YouTube.');let t=await catDescifrar(cfg.youtubeToken);if(t.expiresAt<Date.now()+60000){if(!t.refresh_token)catError('Vuelve a conectar YouTube.');const nuevo=await catGoogleToken({grant_type:'refresh_token',client_id:await catGetSecret('GOOGLE_OAUTH_CLIENT_ID'),client_secret:await catGetSecret('GOOGLE_OAUTH_CLIENT_SECRET'),refresh_token:t.refresh_token});t={...t,...nuevo,expiresAt:Date.now()+(Number(nuevo.expires_in)||3600)*1000};await catGuardarConfig(c,{youtubeToken:await catCifrar(t)});}return {token:t.access_token,config:cfg};}
async function catYTIniciar(c){
 await catExigir(c);const state='tvdc_'+c.eo.codigoEO+'_'+catCrypto.randomBytes(32).toString('hex');
 await catGuardarConfig(c,{oauthState:catCrypto.createHash('sha256').update(state).digest('hex'),oauthMemberId:c.admin.memberId,oauthHasta:new Date(Date.now()+600000)});
 const params={client_id:await catGetSecret('GOOGLE_OAUTH_CLIENT_ID'),redirect_uri:CAT_REDIRECT,response_type:'code',scope:'https://www.googleapis.com/auth/youtube.readonly',access_type:'offline',prompt:'consent select_account',state};
 return {url:'https://accounts.google.com/o/oauth2/v2/auth?'+new URLSearchParams(params).toString()};
}
async function catYTCompletar(c,d){
 await catExigir(c);const cfg=await catGet(CAT_CONFIG,c.eo._id),hash=catCrypto.createHash('sha256').update(String(d.state||'')).digest('hex');
 if(!cfg||cfg.oauthState!==hash||cfg.oauthMemberId!==c.admin.memberId||catFecha(cfg.oauthHasta)<Date.now())catError('La autorización de YouTube venció. Conecta de nuevo.');
 await catGuardarConfig(c,{oauthState:'',oauthMemberId:'',oauthHasta:null});
 if(!d.code||String(d.code).length>4096)catError('YouTube no autorizó la conexión.');
 const t=await catGoogleToken({grant_type:'authorization_code',code:d.code,client_id:await catGetSecret('GOOGLE_OAUTH_CLIENT_ID'),client_secret:await catGetSecret('GOOGLE_OAUTH_CLIENT_SECRET'),redirect_uri:CAT_REDIRECT});
 if(!String(t.scope||'').split(' ').includes('https://www.googleapis.com/auth/youtube.readonly'))catError('Se requiere permiso de consulta de YouTube.');
 const channels=await catYTSolicitar(t.access_token,'channels',{part:'snippet,contentDetails',mine:'true',maxResults:'50'});const ch=channels.items?.[0];if(!ch)catError('La cuenta seleccionada no tiene un canal de YouTube.');
 t.expiresAt=Date.now()+(Number(t.expires_in)||3600)*1000;
 await catGuardarConfig(c,{youtubeToken:await catCifrar(t),youtubeCanalId:ch.id,youtubeCanalNombre:ch.snippet?.title||'',youtubeUploads:ch.contentDetails?.relatedPlaylists?.uploads||''});return {ok:true};
}
function catDuracionISO(s){const p=/^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?)?$/.exec(s||'');return p?Math.floor((+p[1]||0)*86400+(+p[2]||0)*3600+(+p[3]||0)*60+(+p[4]||0)):0;}
function catMetadata(v){return {videoId:v.id,titulo:v.snippet?.title||'Video',descripcion:v.snippet?.description||'',duracionSegundos:catDuracionISO(v.contentDetails?.duration),miniatura:v.snippet?.thumbnails?.medium?.url||'',canal:v.snippet?.channelTitle||'',fechaPublicacion:v.snippet?.publishedAt||'',disponible:v.status?.privacyStatus!=='private'&&v.status?.embeddable!==false&&v.snippet?.liveBroadcastContent!=='live'&&catDuracionISO(v.contentDetails?.duration)>0};}
async function catVideos(token,ids){const map=new Map();for(let i=0;i<ids.length;i+=50){const r=await catYTSolicitar(token,'videos',{part:'snippet,contentDetails,status',id:ids.slice(i,i+50).join(',')});for(const v of r.items||[])map.set(v.id,catMetadata(v));}return map;}
async function catExplorar(c,d){
 await catExigir(c);const {token,config}=await catYTToken(c);let ids=[],fuente='';
 if(d.modo==='PLAYLISTS'){const r=await catYTSolicitar(token,'playlists',{part:'snippet,contentDetails',channelId:config.youtubeCanalId,maxResults:'50',...(d.pagina?{pageToken:String(d.pagina).slice(0,2000)}:{})});return {playlists:(r.items||[]).map(x=>({id:x.id,titulo:x.snippet?.title||'',total:x.contentDetails?.itemCount||0})),siguiente:r.nextPageToken||'',totalPlaylists:r.pageInfo?.totalResults??null};}
 if(d.modo==='VIDEOS'){if(!Array.isArray(d.videos)||d.videos.length>100)catError('Selecciona hasta 100 videos.');ids=d.videos.map(catVideoId);fuente='VIDEOS';}
 else{const pid=d.modo==='CANAL'?config.youtubeUploads:String(d.playlistId||'');if(!/^[A-Za-z0-9_-]{10,100}$/.test(pid))catError('Selecciona una playlist.');const r=await catYTSolicitar(token,'playlistItems',{part:'contentDetails',playlistId:pid,maxResults:'50',...(d.pagina?{pageToken:String(d.pagina).slice(0,2000)}:{})});ids=(r.items||[]).map(x=>x.contentDetails?.videoId).filter(Boolean);fuente=pid;const m=await catVideos(token,ids);return {videos:ids.map((id,i)=>({...m.get(id),videoId:id,fuente,indice:i,disponible:m.get(id)?.disponible===true})),siguiente:r.nextPageToken||'',total:r.pageInfo?.totalResults||0};}
 const map=await catVideos(token,ids);return {videos:ids.map((id,i)=>({...map.get(id),videoId:id,fuente,indice:i,disponible:map.get(id)?.disponible===true})),siguiente:''};
}
async function catImportar(c,d){
 await catExigir(c);
 if(!Array.isArray(d.videos)||!d.videos.length)catError('Selecciona los videos que deseas importar.');
 const ids=[...new Set(d.videos.map(catVideoId))];
 const llave='import-'+c.eo._id;
 try{await wixData.insert(CAT_CONFIG,{_id:llave},ESCRITURA);}
 catch(error){
  if(await catGet(CAT_CONFIG,llave))catError('Ya hay una importación en curso. Inténtalo cuando termine.');
  throw error;
 }
 try{
  const filas=await catItems(c);
  const existentes=new Set(filas.map(x=>x.videoId));
  const nuevos=ids.filter(id=>!existentes.has(id));
  const omitidos=d.videos.length-nuevos.length;
  if(!nuevos.length)return {ok:true,creados:0,omitidos,mensaje:'La selección ya está en tu Catálogo.'};
  const ocupados=new Set(filas.map(x=>x.slot));
  const libres=Array.from({length:CAT_CUPO},(_,i)=>i+1).filter(slot=>!ocupados.has(slot));
  if(nuevos.length>libres.length)catError('La selección supera el cupo disponible.');
  const {token}=await catYTToken(c),map=await catVideos(token,nuevos);
  if(nuevos.some(id=>!map.get(id)?.disponible))catError('Hay videos que no están disponibles para reproducir. Revisa la selección.');
  let creados=0;
  for(const videoId of nuevos){
   const slot=libres.shift();
   await wixData.insert(CAT_COL,{_id:c.eo._id+'-'+slot,eoId:c.eo._id,slot,...map.get(videoId),actualizadoEn:new Date(),clasificacion:'',etiquetas:''},ESCRITURA);
   creados++;
  }
  const aviso=omitidos?' Se omitieron '+omitidos+' selecciones repetidas.':'';
  return {ok:true,creados,omitidos,mensaje:'Videos incorporados: '+creados+'.'+aviso};
 }finally{
  try{await wixData.remove(CAT_CONFIG,llave,ESCRITURA);}
  catch(error){console.error('No se pudo liberar la importación del Catálogo',error?.code);}
 }
}
async function catSeleccion(c,ids){if(!Array.isArray(ids)||!ids.length||ids.length>CAT_CUPO||new Set(ids).size!==ids.length)catError('Selección inválida.');const rows=[];for(const id of ids){const x=await catGet(CAT_COL,id);if(!x||x.eoId!==c.eo._id)catError('El contenido no pertenece a tu cuenta.');rows.push(x);}return rows;}
async function catActualizar(c){await catExigir(c);const rows=await catItems(c),{token}=await catYTToken(c),map=await catVideos(token,rows.map(x=>x.videoId));for(const x of rows){const v=map.get(x.videoId);await wixData.update(CAT_COL,{...x,...(v||{disponible:false}),actualizadoEn:new Date()},ESCRITURA);}return {ok:true,actualizados:rows.length};}
async function catEnviar(c,d){
 await catExigir(c);const rows=await catSeleccion(c,d.ids);if(rows.some(x=>!x.disponible))catError('Retira de la selección los videos no disponibles.');
 let canal=null,playlist=null;if(d.destino==='PLAYLIST')playlist=await playlistEO(c,d.playlistId);else if(d.destino==='CANAL'){canal=await canalEO(c,d.canalId,true);if(fuenteDirectaVirtual(canal)){const pid=referenciaEO(canal.playlistInterna);if(!pid)catError('Habilita la edición de la parrilla del canal antes de agregar contenido.');playlist=await playlistEO(c,pid);}}else catError('Selecciona el destino.');
 if(canal&&!playlist){
  const revision=await revisionesParrilla.leer(canal.codigo);
  if(revision){
   const filas=revision.programada.filas.map(f=>({id:f._id,publicado:f.publicado!==false,datos:null}));
   rows.forEach((x,i)=>filas.push({id:'draft-'+i,publicado:true,datos:{
    tipoContenido:'URL',titulo:x.titulo,url:'https://www.youtube.com/watch?v='+x.videoId,duracionSegundos:x.duracionSegundos
   }}));
   await guardarParrillaDesdeEO(c,{canalId:canal.codigo,revision:revision.programada.revision,filas});
   return {ok:true,agregados:rows.length};
  }
 }
 let agregados=0;for(const x of rows){if(playlist)await op_tvdGuardarElemento(c.admin,{playlistId:playlist._id,titulo:x.titulo,tipoFuente:'YOUTUBE',referenciaVideo:'https://www.youtube.com/watch?v='+x.videoId,duracionSegundos:x.duracionSegundos,activo:true});else await op_tvdGuardarFila(c.admin,{canalId:canal.codigo,tipoContenido:'URL',titulo:x.titulo,url:'https://www.youtube.com/watch?v='+x.videoId,duracionSegundos:x.duracionSegundos,posicion:'FINAL'});agregados++;}return {ok:true,agregados};
}
async function catEjecutar(c,metodo,d={}){
 if(metodo==='catalogoEstado')return catRecuperarCompra(c);
 if(metodo==='catalogoCompraPreparar')return catPrepararCompra(c);
 if(metodo==='catalogoCompraVincular')return catVincular(c,d);
 await catExigir(c);
 if(metodo==='catalogo'){return {catalogo:(await catItems(c)).map(catPublico),estado:await catEstado(c)};}
 if(metodo==='catalogoYTIniciar')return catYTIniciar(c);
 if(metodo==='catalogoYTCompletar')return catYTCompletar(c,d);
 if(metodo==='catalogoYTDesconectar'){await catGuardarConfig(c,{youtubeToken:'',youtubeCanalId:'',youtubeCanalNombre:'',youtubeUploads:'',oauthState:''});return {ok:true};}
 if(metodo==='catalogoExplorar')return catExplorar(c,d);
 if(metodo==='catalogoImportar')return catImportar(c,d);
 if(metodo==='catalogoActualizar')return catActualizar(c);
 if(metodo==='catalogoEliminar'){const rows=await catSeleccion(c,d.ids);for(const x of rows)await wixData.remove(CAT_COL,x._id,ESCRITURA);return {ok:true};}
 if(metodo==='catalogoEnviar')return catEnviar(c,d);
 catError('Acción de catálogo no disponible.');
}


// TVD Audiencia · suscripción independiente por cuenta.
const AUD_PLAN='9847a768-acc4-4104-86db-1823d42bf6b1';
const AUD_CONFIG='TVD_AudienciaConfig',AUD_SUS='TVD_AudienciaSuscripciones';
function audActiva(o){const ahora=Date.now();return o?.planId===AUD_PLAN&&o.status==='ACTIVE'&&(!o.startDate||catFecha(o.startDate)<=ahora)&&(!o.endDate||catFecha(o.endDate)>ahora);}
async function audEstado(c){const a=await audAcceso(c);return {...a,planId:AUD_PLAN,puedeComprar:c.vigente&&c.rol==='ADM_PRINCIPAL'&&!a.habilitado};}
async function audOrdenes(memberId){
 /** @type {TVDOrdenPricing[]} */
 const out=[];for(let offset=0;offset<10000;offset+=50){const r=await tvdConsultarOrdenesPricing(memberId,AUD_PLAN,offset);if(!Array.isArray(r?.orders))catError('No se pudo verificar la suscripción.');out.push(...r.orders.filter(o=>o.buyer?.memberId===memberId&&o.planId===AUD_PLAN));if(r.orders.length<50)return out;}catError('No se pudo completar la consulta de suscripción.');
}
async function audAcceso(c){
 const enlaces=await listarEOAuth(wixData.query(AUD_SUS).eq('eoId',c.eo._id));/** @type {TVDOrdenPricing|null} */ let ultima=null;
 for(const comprador of [...new Set(enlaces.map(x=>x.buyerMemberId))]){for(const o of await audOrdenes(comprador)){if(enlaces.some(x=>x._id===(o._id||o.id))){ultima=o;if(audActiva(o))return {habilitado:true,contratado:true,estado:o.autoRenewCanceled?'Cancelación al finalizar vigencia':'Vigente',hasta:o.endDate||null};}}}
 return {habilitado:false,contratado:enlaces.length>0,estado:ultima?.status==='PAUSED'?'Suspendido':enlaces.length?'Sin vigencia':'Sin contratar',hasta:ultima?.endDate||null};
}
async function audGuardarConfig(c,cambios){const actual=await catGet(AUD_CONFIG,c.eo._id);return wixData.save(AUD_CONFIG,{...actual,_id:c.eo._id,eoId:c.eo._id,...cambios},ESCRITURA);}
async function audPrepararCompra(c){
 if(!c.vigente)catError('SUSCRIPCION_NO_VIGENTE');
 if(c.rol!=='ADM_PRINCIPAL')catError('Sólo el administrador principal puede contratar.');
 const a=await audAcceso(c);if(a.habilitado)catError('Audiencia ya está contratado.');
 const token=catCrypto.randomBytes(32).toString('hex');
 await audGuardarConfig(c,{compraMemberId:c.admin.memberId,compraToken:catCrypto.createHash('sha256').update(token).digest('hex'),compraDesde:new Date()});
 return {planId:AUD_PLAN,token};
}
async function audVincular(c,d){
 if(c.rol!=='ADM_PRINCIPAL'||typeof d.orderId!=='string'||!d.orderId)catError('No se pudo asociar la compra.');
 const config=await catGet(AUD_CONFIG,c.eo._id),prev=await catGet(AUD_SUS,d.orderId);
 if(prev){if(prev.eoId!==c.eo._id)catError('La suscripción ya pertenece a otra cuenta.');return audEstado(c);}
 const hash=catCrypto.createHash('sha256').update(String(d.token||'')).digest('hex');
 if(!config||config.compraMemberId!==c.admin.memberId||hash!==config.compraToken||Date.now()-catFecha(config.compraDesde)>86400000)catError('La sesión de compra venció. Reintenta desde Complementos.');
 const o=(await audOrdenes(c.admin.memberId)).find(x=>(x._id||x.id)===d.orderId);
 if(!o||!audActiva(o)||catFecha(o._createdDate||o.createdDate)<catFecha(config.compraDesde)-60000)catError('El pago aún no está confirmado. Pulsa Verificar compra en unos momentos.');
 try{await wixData.insert(AUD_SUS,{_id:d.orderId,eoId:c.eo._id,buyerMemberId:c.admin.memberId,planId:AUD_PLAN,vinculadoEn:new Date()},ESCRITURA);}catch(e){const link=await catGet(AUD_SUS,d.orderId);if(!link||link.eoId!==c.eo._id)catError('La suscripción ya pertenece a otra cuenta.');}
 await audGuardarConfig(c,{compraToken:'',compraMemberId:'',compraDesde:null});return audEstado(c);
}
async function audRecuperarCompra(c){
 const a=await audAcceso(c);if(a.habilitado)return audEstado(c);
 const cfg=await catGet(AUD_CONFIG,c.eo._id);if(!cfg?.compraToken||cfg.compraMemberId!==c.admin.memberId||Date.now()-catFecha(cfg.compraDesde)>86400000)return audEstado(c);
 // Una intención de compra sólo puede corresponder a una cuenta por comprador.
 const pendientes=await listarEOAuth(wixData.query(AUD_CONFIG).eq('compraMemberId',c.admin.memberId));
 if(pendientes.filter(x=>x.compraToken&&Date.now()-catFecha(x.compraDesde)<86400000).length!==1)return audEstado(c);
 const candidatos=[];for(const o of await audOrdenes(c.admin.memberId)){if(audActiva(o)&&catFecha(o._createdDate||o.createdDate)>=catFecha(cfg.compraDesde)-60000&&!await catGet(AUD_SUS,o._id||o.id))candidatos.push(o);}
 if(candidatos.length===1){const o=candidatos[0];try{await wixData.insert(AUD_SUS,{_id:o._id||o.id,eoId:c.eo._id,buyerMemberId:c.admin.memberId,planId:AUD_PLAN,vinculadoEn:new Date()},ESCRITURA);}catch(e){const link=await catGet(AUD_SUS,o._id||o.id);if(link?.eoId!==c.eo._id)throw e;}await audGuardarConfig(c,{compraToken:'',compraMemberId:'',compraDesde:null});}
 return audEstado(c);
}

// TVD Salida RTMPS · v0.1.0 · adaptación EO del módulo histórico.
// El motor existente todavía debe confirmar el contrato multicanal y su autorización.
// No ofrecer la compra ni permitir activación hasta validar CMS + VPS + interfaz.
const RTMPS_MOTOR_VALIDADO=false;
const RTMPS_PLAN='7c0946c4-9d61-4668-9058-2c195a1c556d';
const RTMPS_CONFIG='TVD_RtmpsConfig',RTMPS_SUS='TVD_RtmpsSuscripciones';
async function rtmpsCanales(c){
 const canales=await listarEOAuth(wixData.query(COL.CANALES).eq('enteOperador',c.eo.codigoContexto).eq('tipo','VPS'));
 const propios=[];
 for(const canal of canales){
  if(canal.codigo==='CH00'||!canal._id)continue;
  if(canal.tvdContratoCanal&&!await tvdCanalComercialDisponible(canal))continue;
  propios.push(canal);
 }
 return propios;
}
function rtmpsActiva(o){
 const ahora=Date.now();
 return o?.planId===RTMPS_PLAN&&o.status==='ACTIVE'&&(!o.startDate||catFecha(o.startDate)<=ahora)&&(!o.endDate||catFecha(o.endDate)>ahora);
}
async function rtmpsOrdenes(memberId){
 /** @type {TVDOrdenPricing[]} */
 const out=[];
 for(let offset=0;offset<10000;offset+=50){
  const r=await tvdConsultarOrdenesPricing(memberId,RTMPS_PLAN,offset);
  if(!Array.isArray(r?.orders))throw Error('SUSCRIPCION_RTMPS_NO_VERIFICADA');
  out.push(...r.orders.filter(o=>o.buyer?.memberId===memberId&&o.planId===RTMPS_PLAN));
  if(r.orders.length<50)return out;
 }
 throw Error('CONSULTA_RTMPS_INCOMPLETA');
}
async function rtmpsAcceso(c){
 const enlaces=await listarEOAuth(wixData.query(RTMPS_SUS).eq('eoId',c.eo._id).eq('planId',RTMPS_PLAN));
 for(const miembro of [...new Set(enlaces.map(x=>x.buyerMemberId).filter(Boolean))]){
  for(const o of await rtmpsOrdenes(miembro)){
   if(rtmpsActiva(o)&&enlaces.some(e=>e._id===(o._id||o.id)&&e.buyerMemberId===miembro))
    return {habilitado:true,contratado:true,estado:o.autoRenewCanceled?'Cancelación al finalizar vigencia':'Vigente',hasta:o.endDate||null};
  }
 }
 return {habilitado:false,contratado:enlaces.length>0,estado:enlaces.length?'Sin vigencia':'Sin contratar',hasta:null};
}
async function rtmpsGuardarCompra(c,cambios){
 const actual=await catGet(RTMPS_CONFIG,c.eo._id);
 return wixData.save(RTMPS_CONFIG,{...actual,_id:c.eo._id,eoId:c.eo._id,...cambios},ESCRITURA);
}
async function rtmpsEstado(c,canales){
 const info={planId:RTMPS_PLAN,elegible:canales.length>0,motorValidado:RTMPS_MOTOR_VALIDADO,
  canales:canales.map(x=>({codigo:x.codigo,nombre:x.nombre||x.codigo})),
  destinos:Object.keys(DESTINOS).map(d=>({destino:d,nombre:DESTINOS[d].nombre,topeSeg:DESTINOS[d].topeSeg}))};
 if(!canales.length)return {...info,habilitado:false,puedeComprar:false,contratado:false,estado:'Requiere canal digital propio'};
 if(!RTMPS_MOTOR_VALIDADO)return {...info,habilitado:false,puedeComprar:false,contratado:false,estado:'Pendiente de validar el motor RTMPS'};
 const a=await rtmpsAcceso(c);
 return {...info,...a,puedeComprar:c.rol==='ADM_PRINCIPAL'&&!a.habilitado};
}
async function rtmpsPreparar(c,canales){
 if(c.rol!=='ADM_PRINCIPAL')throw Error('SOLO_ADMINISTRADOR_PRINCIPAL');
 if(!canales.length)throw Error('CANAL_DIGITAL_PROPIO_REQUERIDO');
 if(!RTMPS_MOTOR_VALIDADO)throw Error('MOTOR_RTMPS_NO_VALIDADO');
 if((await rtmpsAcceso(c)).habilitado)throw Error('COMPLEMENTO_YA_CONTRATADO');
 const miembro=c.admin.memberId;
 const pendientes=await listarEOAuth(wixData.query(RTMPS_CONFIG).eq('compraMemberId',miembro));
 if(pendientes.some(x=>x._id!==c.eo._id&&x.compraToken&&Date.now()-catFecha(x.compraDesde)<86400000))
  throw Error('COMPRA_PENDIENTE_EN_OTRA_CUENTA');
 const token=catCrypto.randomBytes(32).toString('hex');
 await rtmpsGuardarCompra(c,{compraMemberId:miembro,compraToken:catCrypto.createHash('sha256').update(token).digest('hex'),compraDesde:new Date()});
 return {planId:RTMPS_PLAN,token};
}
async function rtmpsVincular(c,canales,d){
 if(c.rol!=='ADM_PRINCIPAL'||!canales.length||!RTMPS_MOTOR_VALIDADO)throw Error('COMPRA_RTMPS_NO_DISPONIBLE');
 const oid=typeof d?.orderId==='string'?d.orderId.trim():'';
 if(!oid||oid.length>100)throw Error('ORDEN_REQUERIDA');
 const cfg=await catGet(RTMPS_CONFIG,c.eo._id),prev=await catGet(RTMPS_SUS,oid);
 if(prev){if(prev.eoId!==c.eo._id||prev.buyerMemberId!==c.admin.memberId||prev.planId!==RTMPS_PLAN)throw Error('ORDEN_VINCULADA_A_OTRA_CUENTA');return rtmpsEstado(c,canales);}
 const hash=catCrypto.createHash('sha256').update(String(d?.token||'')).digest('hex');
 if(!cfg||cfg.compraMemberId!==c.admin.memberId||hash!==cfg.compraToken||!cfg.compraDesde||Date.now()-catFecha(cfg.compraDesde)>86400000)
  throw Error('SESION_COMPRA_VENCIDA');
 const o=(await rtmpsOrdenes(c.admin.memberId)).find(x=>(x._id||x.id)===oid);
 if(!o||!rtmpsActiva(o)||catFecha(o._createdDate||o.createdDate)<catFecha(cfg.compraDesde)-60000)
  throw Error('ORDEN_RTMPS_NO_VERIFICADA');
 try{await wixData.insert(RTMPS_SUS,{_id:oid,eoId:c.eo._id,buyerMemberId:c.admin.memberId,planId:RTMPS_PLAN,vinculadoEn:new Date()},ESCRITURA);}
 catch(e){const link=await catGet(RTMPS_SUS,oid);if(!link||link.eoId!==c.eo._id||link.buyerMemberId!==c.admin.memberId||link.planId!==RTMPS_PLAN)throw e;}
 await rtmpsGuardarCompra(c,{compraToken:'',compraMemberId:'',compraDesde:null});
 return rtmpsEstado(c,canales);
}
async function rtmpsRecuperar(c,canales){
 if(!canales.length||!RTMPS_MOTOR_VALIDADO||c.rol!=='ADM_PRINCIPAL'||(await rtmpsAcceso(c)).habilitado)return rtmpsEstado(c,canales);
 const cfg=await catGet(RTMPS_CONFIG,c.eo._id);
 if(!cfg?.compraToken||cfg.compraMemberId!==c.admin.memberId||!cfg.compraDesde||Date.now()-catFecha(cfg.compraDesde)>=86400000)return rtmpsEstado(c,canales);
 const pendientes=await listarEOAuth(wixData.query(RTMPS_CONFIG).eq('compraMemberId',c.admin.memberId));
 if(pendientes.filter(x=>x.compraToken&&x.compraDesde&&Date.now()-catFecha(x.compraDesde)<86400000).length!==1)return rtmpsEstado(c,canales);
 const candidatos=[];
 for(const o of await rtmpsOrdenes(c.admin.memberId)){
  const oid=o._id||o.id;
  if(oid&&rtmpsActiva(o)&&catFecha(o._createdDate||o.createdDate)>=catFecha(cfg.compraDesde)-60000&&!await catGet(RTMPS_SUS,oid))candidatos.push(o);
 }
 if(candidatos.length===1){
  const oid=candidatos[0]._id||candidatos[0].id;
  try{await wixData.insert(RTMPS_SUS,{_id:oid,eoId:c.eo._id,buyerMemberId:c.admin.memberId,planId:RTMPS_PLAN,vinculadoEn:new Date()},ESCRITURA);}
  catch(e){const link=await catGet(RTMPS_SUS,oid);if(!link||link.eoId!==c.eo._id||link.buyerMemberId!==c.admin.memberId||link.planId!==RTMPS_PLAN)throw e;}
  await rtmpsGuardarCompra(c,{compraToken:'',compraMemberId:'',compraDesde:null});
 }
 return rtmpsEstado(c,canales);
}
async function rtmpsEjecutar(c,metodo,args){
 if(!c.vigente||!c.eo?._id)throw Error('SUSCRIPCION_NO_VIGENTE');
 const canales=await rtmpsCanales(c);
 if(metodo==='rtmpsCompraEstado')return rtmpsRecuperar(c,canales);
 if(metodo==='rtmpsCompraPreparar')return rtmpsPreparar(c,canales);
 if(metodo==='rtmpsCompraVincular')return rtmpsVincular(c,canales,args[0]);
 if(metodo==='rtmpsEstado')return rtmpsEstado(c,canales);
 throw Error('METODO_RTMPS_NO_PERMITIDO');
}
