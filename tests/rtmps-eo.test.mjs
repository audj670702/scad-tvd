import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';

const source=fs.readFileSync(new URL('../wix/backend/tvdSalidas.js',import.meta.url),'utf8');
const plan='7c0946c4-9d61-4668-9058-2c195a1c556d', motor='m'.repeat(48);
const chan=(id,codigo,eo,extra={})=>({_id:id,codigo,enteOperador:eo,tipo:'VPS',activo:true,rutaHls:'https://tvdigital.scad.mx/cfcx/'+codigo+'/index.m3u8',tokenVps:'legacy-'+id,...extra});
const c1=chan('c1','CH01','CTX1'),c2=chan('c2','CH02','CTX2'),c0=chan('c0','CH00','CTX1'),virt=chan('cv','CH03','CTX1',{tipo:'VIRTUAL'}),off=chan('off','CH04','CTX1',{activo:false});
function entorno(gate,piloto='') {
 const eo1={_id:'e1',app:'TVD',activo:true,codigoContexto:'CTX1'},eo2={_id:'e2',app:'TVD',activo:true,codigoContexto:'CTX2'};
 const tables={TVD_Salidas:[{_id:'legacy1',destino:'facebook',canalId:'CH01',activa:true,rtmpsUrl:'rtmps://legacy.example/rtmp',secretoClave:'legacy-only',iniciadaEn:new Date()}],
 TVD_Canales:[c1,c2,c0,virt,off],SCaD_EO:[eo1,eo2],TVD_RtmpsSuscripciones:[
 {_id:'o1',eoId:'e1',planId:plan,buyerMemberId:'u1'},{_id:'o2',eoId:'e2',planId:plan,buyerMemberId:'u2'}],TVD_Parrilla:[]};
 const states=new Map([['u1','ACTIVE'],['u2','ACTIVE']]);
 const db={query(col){let predicates=[],limit=100;const q={eq(k,v){predicates.push(x=>x[k]===v);return q},isEmpty(k){predicates.push(x=>x[k]==null||x[k]==='');return q},limit(n){limit=n;return q},async find(){const items=(tables[col]||[]).filter(x=>predicates.every(f=>f(x))).slice(0,limit).map(x=>structuredClone(x));return{items,hasNext:()=>false}}};return q},async save(col,item){const arr=tables[col]??(tables[col]=[]),i=arr.findIndex(x=>x._id===item._id);if(i<0)arr.push(structuredClone(item));else arr[i]=structuredClone(item);return structuredClone(item)},async update(col,item){assert(tables[col].some(x=>x._id===item._id));return this.save(col,item)},async insert(col,item){return this.save(col,item)}};
 const ctx=vm.createContext({wixData:db, Buffer, URL,createHash,randomUUID,timingSafeEqual,Date,
 COL:{SALIDAS:'TVD_Salidas',CANALES:'TVD_Canales',PARRILLA:'TVD_Parrilla'},OPC:{},texto:(v,n)=>String(v||'').slice(0,n).trim(),normalizarCodigo:x=>x,fechaValida:v=>v?new Date(v):null,calcularLineaDeTiempo:async()=>({filas:[],alAire:null}),getSecret:async()=>motor,tvdVigenciaEO:async()=>true,tvdCanalComercialDisponible:async()=>true,orders:{managementListOrders:async({buyerIds})=>({orders:[{_id:buyerIds[0]==='u1'?'o1':'o2',buyer:{memberId:buyerIds[0]},planId:plan,status:states.get(buyerIds[0]),endDate:new Date(Date.now()+600000)}]})},elevate:x=>x});
 vm.runInContext(source.replace(/^import .*;$/gm,'').replace(/^export \{ normalizarCodigo \};$/m,'').replace(/\bexport /g,'').replace('const RTMPS_MOTOR_VALIDADO = false','const RTMPS_MOTOR_VALIDADO = '+gate).replace(/const RTMPS_PILOTO_EO = '[^']*'/,'const RTMPS_PILOTO_EO = '+JSON.stringify(piloto))+'\n;globalThis.api={rtmpsCanalElegible,validarUrlEO,rtmpsAccesoEO,listarSalidasEO,operarSalidaEO,salidasParaVps,registrarEstadoVps,comerciales};',ctx);
 return {api:ctx.api,tables,states};
}
const {api:a}=entorno(false);
assert.equal((await a.salidasParaVps(motor)).habilitado,false);
await assert.rejects(a.operarSalidaEO('e1',c1,'rtmpsGuardar',{}),/MOTOR_RTMPS_NO_VALIDADO/);

const {api,tables,states}=entorno(true);
assert.equal(await api.rtmpsCanalElegible(c1,'CTX1'),true);
for(const c of [c2,c0,virt,off]) assert.equal(await api.rtmpsCanalElegible(c,'CTX1'),false);
assert.throws(()=>api.validarUrlEO('youtube','rtmps://evil.example/live2'),/RTMPS_URL_INVALIDA/);
assert.throws(()=>api.validarUrlEO('youtube','rtmp://a.rtmps.youtube.com/live2'),/RTMPS_URL_INVALIDA/);
assert.throws(()=>api.validarUrlEO('facebook','rtmps://live-api-s.facebook.com/rtmp/clave'),/RTMPS_URL_INVALIDA/);
assert.throws(()=>api.validarUrlEO('youtube','rtmps://a.rtmps.youtube.com/live2?key=secreta'),/RTMPS_URL_INVALIDA/);
await assert.rejects(api.listarSalidasEO('e1',c2),/CANAL_NO_AUTORIZADO/);
const guardar=(eo,c,clave)=>api.operarSalidaEO(eo,c,'rtmpsGuardar',{destino:'youtube',rtmpsUrl:'rtmps://a.rtmps.youtube.com/live2',clave,topeSeg:0,sesionId:''});
await guardar('e1',c1,'CLAVE_A');
await guardar('e2',c2,'CLAVE_B');
for (const [eo,c] of [['e1',c1],['e2',c2]]) {
 const r=await api.listarSalidasEO(eo,c);
 assert.equal(JSON.stringify(r).includes('CLAVE_'),false);
 assert.equal(r.salidas[1].claveConfigurada,true);
 await api.operarSalidaEO(eo,c,'rtmpsIniciar',{destino:'youtube',modo:'MANUAL',sesionId:''});
}
let r=await api.salidasParaVps(motor);assert.equal(r.protocolo,2);assert.equal(r.salidas.length,2);
assert.equal(new Set(r.salidas.map(s=>s.id)).size,2);
const s1=r.salidas.find(s=>s.canalId==='CH01'),s2=r.salidas.find(s=>s.canalId==='CH02');
assert.equal(s1.clave,'CLAVE_A');assert.equal(s2.clave,'CLAVE_B');assert.equal(s1.activa,true);assert.equal(s2.activa,true);
assert(Date.parse(s1.venceEn)>Date.now());
const vieja=await api.salidasParaVps('legacy-c1');
assert.equal(vieja.salidas.length,1);assert.equal(vieja.salidas[0].clave,'legacy-only');
assert.equal((await api.salidasParaVps('invalido')).ok,false);
const report={protocolo:2,id:s1.id,canalId:s1.canalId,destino:s1.destino,sesion:s1.sesion,estado:'TRANSMITIENDO',error:''};
assert.equal((await api.registrarEstadoVps('legacy-c1',report)).ok,false);
assert.equal((await api.registrarEstadoVps(motor,{...report,sesion:s2.sesion})).ok,false);
assert.equal((await api.registrarEstadoVps(motor,{...report,error:'CLAVE_A'})).ok,false);
assert.equal((await api.registrarEstadoVps(motor,report)).ok,true);
assert.equal((await api.listarSalidasEO('e1',c1)).salidas[1].estadoVps,'TRANSMITIENDO');
await assert.rejects(api.operarSalidaEO('e1',c1,'rtmpsDetener',{destino:'youtube',sesionId:s2.sesion}),/SALIDA_CAMBIO_ACTUALIZA/);
await api.operarSalidaEO('e1',c1,'rtmpsDetener',{destino:'youtube',sesionId:s1.sesion});
r=await api.salidasParaVps(motor);assert.equal(r.salidas.find(s=>s.id===s1.id).activa,false);assert.equal(r.salidas.find(s=>s.id===s2.id).activa,true);
states.set('u2','PAUSED');api.comerciales.clear();
r=await api.salidasParaVps(motor);assert.equal(r.salidas.find(s=>s.id===s2.id).activa,false);
assert.equal((await api.listarSalidasEO('e2',c2)).salidas[1].motivoFin,'SUSCRIPCION');
states.set('u2','ACTIVE');api.comerciales.clear();
r=await api.salidasParaVps(motor);assert.equal(r.salidas.find(s=>s.id===s2.id).activa,false,'no reanudar automáticamente tras revocación');
assert.equal(tables.TVD_Salidas.filter(s=>s.tipoRegistro==='EO_CFG').length,2);
console.log('OK: gate, elegibilidad, URL, aislamiento EO/canal/destino, credenciales, sesión, reporte, detener independiente, revocación sin reanudación.');

const piloto=entorno(false,'e2');
assert.equal((await piloto.api.salidasParaVps(motor)).habilitado,true);
await assert.rejects(piloto.api.operarSalidaEO('e1',c1,'rtmpsGuardar',{}),/MOTOR_RTMPS_NO_VALIDADO/);
await piloto.api.operarSalidaEO('e2',c2,'rtmpsGuardar',{destino:'youtube',rtmpsUrl:'rtmps://a.rtmps.youtube.com/live2',clave:'CLAVE_PILOTO',topeSeg:0,sesionId:''});
await piloto.api.operarSalidaEO('e2',c2,'rtmpsIniciar',{destino:'youtube',modo:'MANUAL',sesionId:''});
const otra=structuredClone(tables.TVD_Salidas.find(s=>s.tipoRegistro==='EO_CFG'&&s.eoId==='e1'));otra.activa=true;
piloto.tables.TVD_Salidas.push(otra);
const salidasPiloto=(await piloto.api.salidasParaVps(motor)).salidas;
assert.equal(salidasPiloto.length,1);
assert.equal(salidasPiloto[0].canalId,'CH02');assert.equal(salidasPiloto[0].activa,true);
assert.equal((await piloto.api.registrarEstadoVps(motor,report)).ok,false);
console.log('OK: piloto limitado a CH02/EO autorizada, aislamiento y bloqueo de otras EO.');
