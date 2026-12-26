import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync(new URL('../wix/backend/tvdPanel.web.js',import.meta.url),'utf8').split('// TVD Salida RTMPS · v0.2.0')[1].replace(/^.*?\n/,'');
function suite(pilot=false){
 const data=[{_id:'1',codigo:'CH01',tipo:'VPS',enteOperador:'EO_A',nombre:'Canal A'},{_id:'2',codigo:'CH02',tipo:'VPS',enteOperador:'EO_B'},{_id:'3',codigo:'CH03',tipo:'YT',enteOperador:'EO_A'},{_id:'4',codigo:'CH00',tipo:'VPS',enteOperador:'EO_A'},{_id:'5',codigo:'CH04',tipo:'VPS',enteOperador:'EO_A',tvdContratoCanal:'caducado'}];
 const ctx={console,Date,Error,Set,rtmpsMotorHabilitado:(eo,codigo)=>pilot&&eo._id==='EO_B'&&(codigo===undefined||codigo==='CH02'),rtmpsAccesoEO:async()=>({habilitado:false,contratado:false,estado:'Sin contratar'}),RTMPS_PLAN:'plan',DESTINOS:{facebook:{nombre:'Facebook',topeSeg:14100},youtube:{nombre:'YouTube',topeSeg:0}},COL:{CANALES:'TVD_Canales'},wixData:{query(col){assert.equal(col,'TVD_Canales','No consultar CMS comercial con motor no validado');let a=data;return {eq(k,v){a=a.filter(x=>x[k]===v);return this},items(){return a}}}},listarEOAuth:async q=>q.items(),rtmpsCanalElegible:async(c,eo)=>c.tipo==='VPS'&&c.codigo!=='CH00'&&c.enteOperador===eo&&!c.tvdContratoCanal};
 vm.createContext(ctx);vm.runInContext(source+'\nthis.run=rtmpsEjecutar;',ctx);
 return {run:ctx.run,c:{vigente:true,eo:{_id:'EO_A',codigoContexto:'EO_A'},rol:'ADM_PRINCIPAL',admin:{memberId:'M1'}}};
}
test('RTMPS: aislamiento EO, sólo digital propio y comercialmente vigente; compra y operación bloqueadas',async()=>{
 const {run,c}=suite(),state=await run(c,'rtmpsCompraEstado',[]);
 assert.equal(state.elegible,true);assert.deepEqual(Array.from(state.canales,x=>x.codigo),['CH01']);assert.equal(state.puedeComprar,false);assert.equal(state.motorValidado,false);
 await assert.rejects(()=>run(c,'rtmpsCompraPreparar',[]),/MOTOR_RTMPS_NO_VALIDADO/);
 for(const op of ['rtmpsListar','rtmpsGuardar','rtmpsIniciar','rtmpsDetener'])await assert.rejects(()=>run(c,op,[{}]),/MOTOR_RTMPS_NO_VALIDADO/);
 const sinDigital={...c,eo:{_id:'EO_C',codigoContexto:'EO_C'}};
 assert.equal((await run(sinDigital,'rtmpsEstado',[])).elegible,false);
 await assert.rejects(()=>run({...c,vigente:false},'rtmpsEstado',[]),/SUSCRIPCION_NO_VIGENTE/);
});

test('RTMPS: piloto sólo EO_B / CH02 y sin activar automáticamente suscripción',async()=>{
 const {run,c}=suite(true),otro={...c,eo:{_id:'EO_B',codigoContexto:'EO_B'}};
 const state=await run(otro,'rtmpsEstado',[]);
 assert.equal(state.motorValidado,true);assert.equal(state.puedeComprar,true);assert.equal(state.habilitado,false);
 assert.deepEqual(Array.from(state.canales,x=>x.codigo),['CH02']);
 assert.equal((await run(c,'rtmpsEstado',[])).puedeComprar,false);
 assert.equal((await run({...otro,rol:'USU'},'rtmpsEstado',[])).puedeComprar,false);
});
