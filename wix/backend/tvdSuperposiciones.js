/* TVD · backend/tvdSuperposiciones.js · v0.1.0
 * Privado de backend. El acceso del panel viene del resolverEO vigente.
 */
import wixData from 'wix-data';
import { orders } from 'wix-pricing-plans.v2';
import { elevate } from 'wix-auth';
import { createHash } from 'crypto';
import { COL, urlLogotipoCanal } from 'backend/tvdNucleo';
import { tvdVigenciaEO } from 'backend/tvdComercial';
import { guardarRevision, aplicarRevision, estadoPublico } from 'backend/tvdSuperposicionesCore';

const PLAN='a17d5af5-0855-41e4-9b21-d7f28a7d278c';
const CONFIG='TVD_SuperposicionesConfig', SUS='TVD_SuperposicionesSuscripciones', REV='TVD_SuperposicionesRevisiones';
const READ={suppressAuth:true,consistentRead:true},WRITE={suppressAuth:true};
const listarOrdenes=elevate(orders.managementListOrders);
const cacheEO=new Map();
const vacio=()=>({revision:0,borrador:{recursos:[],composiciones:[],asignaciones:{}},publicaciones:{}});
async function listar(q){let r=await q.limit(100).find(READ);const a=[...r.items];while(r.hasNext()){r=await r.next();a.push(...r.items);}return a;}
async function obtener(col,id){const r=await wixData.query(col).eq('_id',id).limit(1).find(READ);return r.items[0]||null;}
function fecha(v){const n=new Date(v).getTime();return Number.isFinite(n)?n:0;}
function activa(o,memberId){
 const ahora=Date.now();
 return o?.planId===PLAN&&o.buyer?.memberId===memberId&&o.status==='ACTIVE'&&(!o.startDate||fecha(o.startDate)<=ahora)&&(!o.endDate||fecha(o.endDate)>ahora);
}
async function ordenes(memberId){
 const salida=[];
 for(let offset=0;offset<10000;offset+=50){
  const r=await listarOrdenes({buyerIds:[memberId],planIds:[PLAN],fieldSet:'FULL',limit:50,offset});
  if(!Array.isArray(r?.orders))throw Error('SUSCRIPCION_NO_VERIFICADA');
  salida.push(...r.orders.filter(o=>o.buyer?.memberId===memberId&&o.planId===PLAN));
  if(r.orders.length<50)return salida;
 }
 throw Error('CONSULTA_INCOMPLETA');
}
async function acceso(eo){
 const enlaces=await listar(wixData.query(SUS).eq('eoId',eo._id).eq('planId',PLAN));
 for(const memberId of [...new Set(enlaces.map(e=>e.buyerMemberId).filter(Boolean))]){
  for(const o of await ordenes(memberId)){
   if(!activa(o,memberId)||!enlaces.some(e=>e._id===(o._id||o.id)&&e.buyerMemberId===memberId))continue;
   return {habilitado:true,estado:o.autoRenewCanceled?'Cancelación al finalizar vigencia':'Vigente',hasta:o.endDate?fecha(o.endDate):Infinity};
  }
 }
 return {habilitado:false,estado:enlaces.length?'Sin vigencia':'Sin contratar'};
}
function estadoCompra(c,a){return {habilitado:a.habilitado,estado:a.estado,planId:PLAN,puedeComprar:c.vigente&&c.rol==='ADM_PRINCIPAL'&&!a.habilitado};}
async function recuperar(c){
 let a=await acceso(c.eo);
 if(a.habilitado||c.rol!=='ADM_PRINCIPAL')return a;
 const cfg=await obtener(CONFIG,c.eo._id),member=c.admin.memberId;
 if(cfg?.compraMemberId!==member||Date.now()-fecha(cfg.compraDesde)>=86400000||!cfg.compraDesde)return a;
 const pendientes=await listar(wixData.query(CONFIG).eq('compraMemberId',member));
 if(pendientes.filter(x=>x.compraDesde&&Date.now()-fecha(x.compraDesde)<86400000).length!==1)return a;
 const candidatos=[];
 for(const o of await ordenes(member)){
  const oid=o._id||o.id;
  if(oid&&activa(o,member)&&fecha(o._createdDate||o.createdDate)>=fecha(cfg.compraDesde)-60000&&!await obtener(SUS,oid))candidatos.push(o);
 }
 if(candidatos.length!==1)return a;
 const oid=candidatos[0]._id||candidatos[0].id;
 try{await wixData.insert(SUS,{_id:oid,eoId:c.eo._id,buyerMemberId:member,planId:PLAN,vinculadoEn:new Date()},WRITE);}
 catch(e){const link=await obtener(SUS,oid);if(link?.eoId!==c.eo._id)throw e;}
 await wixData.save(CONFIG,{...cfg,compraMemberId:'',compraDesde:null},WRITE);
 return acceso(c.eo);
}
async function preparar(c){
 if(c.rol!=='ADM_PRINCIPAL')throw Error('SOLO_ADMINISTRADOR_PRINCIPAL');
 if((await recuperar(c)).habilitado)throw Error('COMPLEMENTO_YA_CONTRATADO');
 const member=c.admin.memberId;
 const pendientes=await listar(wixData.query(CONFIG).eq('compraMemberId',member));
 if(pendientes.some(x=>x._id!==c.eo._id&&x.compraDesde&&Date.now()-fecha(x.compraDesde)<86400000))throw Error('COMPRA_PENDIENTE_EN_OTRA_CUENTA');
 const cfg=await obtener(CONFIG,c.eo._id);
 // Un reintento conserva la fecha inicial para no perder una orden pendiente de confirmación.
 if(!(cfg?.compraMemberId===member&&cfg.compraDesde&&Date.now()-fecha(cfg.compraDesde)<86400000)){
  await wixData.save(CONFIG,{...cfg,_id:c.eo._id,eoId:c.eo._id,compraMemberId:member,compraDesde:new Date()},WRITE);
 }
 return {planId:PLAN};
}
async function actual(eo){
 const r=await wixData.query(REV).eq('eoId',eo._id).eq('contexto',eo.codigoContexto).descending('revision').limit(1).find(READ);
 const row=r.items[0];
 if(!row)return vacio();
 if(!row.datos||row.datos.revision!==row.revision)throw Error('REVISION_INVALIDA');
 return row.datos;
}
async function propios(eo){return listar(wixData.query(COL.CANALES).eq('enteOperador',eo.codigoContexto));}
function contexto(canales){
 // Primera etapa: imágenes del propio canal ya cargadas y autorizadas; sin URLs externas.
 const urls=new Set(canales.map(c=>urlLogotipoCanal(c.logotipo)).filter(Boolean));
 return {canalesPropios:canales.map(c=>c.codigo),imagenPermitida:u=>urls.has(u)};
}
function respuesta(a,canales,s){
 const publicadas={};
 for(const c of canales){const p=s.publicaciones[c.codigo];if(p?.canalRegistroId===c._id)publicadas[c.codigo]={revision:p.revision};}
 return {habilitado:true,estado:a.estado,revision:s.revision,borrador:s.borrador,canales:canales.map(c=>({codigo:c.codigo,nombre:c.nombre||c.codigo,logo:urlLogotipoCanal(c.logotipo)||''})),publicadas};
}
async function insertar(eo,s){
 // Insertar, nunca actualizar la cabecera: _id determinista por revisión evita dos ganadores concurrentes.
 const _id=createHash('sha256').update(eo._id+'|'+eo.codigoContexto+'|'+s.revision).digest('hex').slice(0,36);
 if(JSON.stringify(s).length>90000)throw Error('LIMITE_DE_ALMACENAMIENTO');
 try{await wixData.insert(REV,{_id,eoId:eo._id,contexto:eo.codigoContexto,revision:s.revision,datos:s},WRITE);}
 catch(e){const r=await wixData.query(REV).eq('_id',_id).limit(1).find(READ);if(r.items.length)throw Error('REVISION_CONFLICTO');throw e;}
}
export async function ejecutarSuperposiciones(c,metodo,entrada){
 if(!c?.vigente||!c.eo?._id)throw Error('SUSCRIPCION_NO_VIGENTE');
 if(metodo==='superposicionesCompraPreparar')return preparar(c);
 if(metodo==='superposicionesCompraEstado')return estadoCompra(c,await recuperar(c));
 const a=await acceso(c.eo);
 if(!a.habilitado){if(metodo==='superposicionesEstado')return a;throw Error('COMPLEMENTO_NO_VIGENTE');}
 const canales=await propios(c.eo),ctx=contexto(canales),s=await actual(c.eo);
 if(metodo==='superposicionesEstado')return respuesta(a,canales,s);
 if(metodo!=='superposicionesGuardar'&&metodo!=='superposicionesAplicar')throw Error('METODO_NO_PERMITIDO');
 // La asignación publicada se liga a la identidad del registro del canal.
 let siguiente;
 if(metodo==='superposicionesGuardar')siguiente=guardarRevision(s,entrada,ctx);
 else{
  siguiente=aplicarRevision(s,entrada,ctx);
  const canal=canales.find(x=>x.codigo===entrada.canal);
  if(!canal)throw Error('CANAL_NO_PROPIO');
  if(siguiente.publicaciones[canal.codigo])siguiente.publicaciones[canal.codigo].canalRegistroId=canal._id;
 }
 await insertar(c.eo,siguiente);cacheEO.delete(c.eo.codigoContexto);
 return respuesta(a,canales,siguiente);
}
async function datosPublicosEO(contexto){
 const previo=cacheEO.get(contexto);
 if(previo&&Date.now()<previo.vence)return previo.tarea;
 const tarea=(async()=>{
  const r=await wixData.query('SCaD_EO').eq('app','TVD').eq('activo',true).eq('codigoContexto',contexto).limit(2).find(READ);
  if(r.items.length!==1)return null;
  const eo=r.items[0];if(!await tvdVigenciaEO(eo))return null;
  const a=await acceso(eo);if(!a.habilitado)return null;
  return {a,s:await actual(eo)};
 })();
 if(cacheEO.size>=200)cacheEO.clear();
 cacheEO.set(contexto,{tarea,vence:Date.now()+15000});
 try{return await tarea;}catch(e){if(cacheEO.get(contexto)?.tarea===tarea)cacheEO.delete(contexto);throw e;}
}
export async function agregarSuperposicionesPublicas(canales){
 // Se consultan únicamente los canales ya autorizados por el filtro público TVD.
 // Fallo aislado: jamás retirar un canal ni afectar la señal por falta del complemento.
 if(!Array.isArray(canales)||!canales.length)return canales;
 let registros;
 try{
  const codigos=[...new Set(canales.map(c=>c.codigo))],filas=[];
  for(let i=0;i<codigos.length;i+=50)filas.push(...await listar(wixData.query(COL.CANALES).hasSome('codigo',codigos.slice(i,i+50))));
  registros=new Map();
  for(const f of filas)registros.set(f.codigo,registros.has(f.codigo)?null:f);
 }catch(_){return canales;}
 const porEO=new Map();
 return Promise.all(canales.map(async canal=>{
  try{
   const registro=registros.get(canal.codigo),contexto=registro?.enteOperador;
   if(!contexto)return canal;
   if(!porEO.has(contexto))porEO.set(contexto,datosPublicosEO(contexto));
   const t=await porEO.get(contexto),p=t?.s.publicaciones[canal.codigo];
   if(!p||p.canalRegistroId!==registro._id)return canal;
   const datos=estadoPublico(p,{habilitado:t.a.habilitado,limiteVigencia:t.a.hasta});
   return datos?{...canal,superposiciones:datos}:canal;
  }catch(_){return canal;}
 }));
}
