// Página Panel_TVD_EO · /panel-tvd-eo · #seccPanel y #htmlPanel · v0.2.22
// Complemento Salida RTMPS: conserva el protocolo HTML 0.2.14; habilitación en backend.
import { authentication, currentMember } from 'wix-members-frontend';
import { customPurchaseFlow } from 'wix-pricing-plans-frontend';
import wixLocation from 'wix-location-frontend';
import { tvdEOAcceso, tvdEOEjecutar } from 'backend/tvdPanel.web';
const VERSION='0.2.14';
const METODOS=['rtmpsCompraEstado','rtmpsCompraPreparar','rtmpsCompraVincular','rtmpsEstado','rtmpsListar','rtmpsGuardar','rtmpsIniciar','rtmpsDetener','canalesCompraEstado','canalesCompraPreparar','superposicionesCompraEstado','superposicionesCompraPreparar','superposicionesEstado','superposicionesGuardar','superposicionesAplicar','programacionCompraEstado','programacionEstado','programacionGuardar','programacionCompraPreparar','programacionCompraVincular','audienciaEstado','audienciaCompraPreparar','audienciaCompraVincular','catalogoEstado','catalogoCompraPreparar','catalogoCompraVincular','catalogoYTIniciar','catalogoYTCompletar','catalogoYTDesconectar','catalogoExplorar','catalogoImportar','catalogoActualizar','catalogoEliminar','catalogoEnviar','destinosCanal','guardarGestionCanal','registrarAudiencia','recepcionCanal','guardarLogotipo','audiencia','asignarPlaylistCanal','monitor','canales','parrilla','playlists','elementos','catalogo','guardarFila','guardarParrillaBorrador','reordenarFilas','cambiarActiva','eliminarFila','transmitirAhora','guardarPlaylist','eliminarPlaylist','guardarElemento','cambiarEstadoElemento','eliminarElemento','reordenarElementos','driveEstado', 'driveIniciarCarga', 'driveConfirmarCarga',];
let panel,listo=false,revision=0,ocupado=false;
let codigoEO='',identidad={nombre:'',email:''},ultimo={estado:'CARGANDO',mensaje:'Comprobando acceso…'};
function avisoCatalogo(mensaje,vista='complementos'){if(listo)panel.postMessage({tipo:'TVD_CATALOGO_EVENTO',version:VERSION,mensaje,vista});}
function enviar(datos){ultimo={...datos,sesion:authentication.loggedIn(),identidad:authentication.loggedIn()?identidad:null,version:VERSION};if(listo)panel.postMessage({tipo:'TVD_EO_ESTADO',...ultimo});}

async function leerIdentidad(){
 if(!authentication.loggedIn()){
  return {nombre:'',email:'',avatarUrl:''};
 }
 try{
  const m=await currentMember.getMember({fieldsets:['FULL']});
  const c=m?.contactDetails;
  let avatarUrl=m?.profile?.profilePhoto?.url||'';
  if(avatarUrl.startsWith('//')){
   avatarUrl='https:'+avatarUrl;
  }
  if(avatarUrl.startsWith('wix:image://v1/')){
   const mediaId=avatarUrl
    .replace('wix:image://v1/','')
    .split('/')[0];
   avatarUrl='https://static.wixstatic.com/media/'+mediaId;
  }
  return {
   nombre:[c?.firstName,c?.lastName]
    .filter(Boolean).join(' ')||m?.profile?.nickname||'',
   email:m?.loginEmail||'',
   avatarUrl
  };
 }catch(_){
  return {nombre:'',email:'',avatarUrl:''};
 }
}

async function resolver(codigo=codigoEO){
 const turno=++revision;identidad={nombre:'',email:''};enviar({estado:'CARGANDO',mensaje:'Validando acceso…'});
 try{const cuenta=await leerIdentidad();if(turno!==revision)return;identidad=cuenta;enviar({estado:'CARGANDO',mensaje:'Validando acceso…'});const r=await tvdEOAcceso(codigo);if(turno!==revision)return;codigoEO=r.eo?.codigoEO||'';enviar(r);}
 catch(_){if(turno===revision)enviar({estado:'ERROR',mensaje:'No se pudo validar el acceso. Intenta nuevamente.'});}
}
async function accion(m){
 if(ocupado)return;ocupado=true;
 try{
  if(m.accion==='LOGIN'){try{await authentication.promptLogin();}catch(_){}await resolver();}
  if(m.accion==='SALIR'){++revision;codigoEO='';identidad={nombre:'',email:''};enviar({estado:'CARGANDO',mensaje:'Cerrando sesión…'});await authentication.logout();enviar({estado:'NO_LOGIN',mensaje:'Sesión cerrada.'});}
  if(m.accion==='REINTENTAR')await resolver();
  if(m.accion==='ELEGIR_EO'&&typeof m.codigoEO==='string')await resolver(m.codigoEO);
  if(m.accion==='MIS_SUSCRIPCIONES'){const miembro=await currentMember.getMember({fieldsets:['FULL']});const slug=miembro?.profile?.slug;if(!slug)throw new Error('PERFIL_NO_DISPONIBLE');wixLocation.to('https://www.scad.mx/members-area/'+encodeURIComponent(slug)+'/my-subscriptions?disableScrollToTop=true&mensaje='+encodeURIComponent('https://www.scad.mx/panel-tvd-eo'));}
  if(m.accion==='CONECTAR_YOUTUBE'&&codigoEO){const r=await tvdEOEjecutar({codigoEO,metodo:'catalogoYTIniciar'});wixLocation.to(r.url);}
  if(m.accion==='COMPRAR_CATALOGO'&&codigoEO){avisoCatalogo('Abriendo la página de contratación…');const prep=await tvdEOEjecutar({codigoEO,metodo:'catalogoCompraPreparar'});await customPurchaseFlow.navigateToCheckout({planId:prep.planId,thankYouPage:{navigation:{type:'url',url:'https://www.scad.mx/panel-tvd-eo?codigoEO='+encodeURIComponent(codigoEO)}}});}
  if(m.accion==='COMPRAR_AUDIENCIA'&&codigoEO){avisoCatalogo('Abriendo la página de contratación…');const prep=await tvdEOEjecutar({codigoEO,metodo:'audienciaCompraPreparar'});await customPurchaseFlow.navigateToCheckout({planId:prep.planId,thankYouPage:{navigation:{type:'url',url:'https://www.scad.mx/panel-tvd-eo?codigoEO='+encodeURIComponent(codigoEO)}}});}
  if(m.accion==='COMPRAR_PROGRAMACION'&&codigoEO){avisoCatalogo('Abriendo la página de contratación…');const prep=await tvdEOEjecutar({codigoEO,metodo:'programacionCompraPreparar'});await customPurchaseFlow.navigateToCheckout({planId:prep.planId,thankYouPage:{navigation:{type:'url',url:'https://www.scad.mx/panel-tvd-eo?codigoEO='+encodeURIComponent(codigoEO)+'&compraProgramacion=1'}}});}
  if(m.accion==='COMPRAR_CANALES'&&codigoEO){
   const eo=codigoEO,turno=revision;
   avisoCatalogo('Reservando el canal y abriendo la contratación…');
   const prep=await tvdEOEjecutar({codigoEO:eo,metodo:'canalesCompraPreparar',args:[typeof m.anteriorId==='string'?m.anteriorId:'']});
   if(turno!==revision||eo!==codigoEO)return;
   if(prep.ok!==true){const mensajes={CANALES_COMPRA_PENDIENTE_EN_OTRA_CUENTA:'Existe una contratación pendiente en otra EO.',CANALES_COMPRA_EN_VERIFICACION:'La contratación se está verificando. No vuelvas a pagar.',CANALES_ORDEN_SIN_ASIGNAR_CONTACTA_SOPORTE:'Hay una orden sin asignar. Contacta a soporte.',SIN_CANALES_DISPONIBLES:'No hay canales disponibles.',CANALES_REACTIVACION_NO_DISPONIBLE:'El canal ya no se puede reactivar.',ALTA_TVD_EN_PROCESO:'Hay otra operación en curso. Intenta nuevamente.'};avisoCatalogo(mensajes[prep.codigo]||'No se pudo preparar la contratación. Intenta nuevamente.');return;}
   await customPurchaseFlow.navigateToCheckout({planId:prep.planId,thankYouPage:{navigation:{type:'url',url:'https://www.scad.mx/panel-tvd-eo?codigoEO='+encodeURIComponent(eo)+'&compraCanales=1'}}});
  }
  if(m.accion==='COMPRAR_RTMPS'&&codigoEO&&ultimo.estado==='AUTORIZADO'){const prep=await tvdEOEjecutar({codigoEO,metodo:'rtmpsCompraPreparar'});await customPurchaseFlow.navigateToCheckout({planId:prep.planId,thankYouPage:{navigation:{type:'url',url:'https://www.scad.mx/panel-tvd-eo?codigoEO='+encodeURIComponent(codigoEO)+'&compraRTMPS=1'}}});}
  if(m.accion==='COMPRAR_SUPERPOSICIONES'&&codigoEO){avisoCatalogo('Abriendo la página de contratación…');const prep=await tvdEOEjecutar({codigoEO,metodo:'superposicionesCompraPreparar'});await customPurchaseFlow.navigateToCheckout({planId:prep.planId,thankYouPage:{navigation:{type:'url',url:'https://www.scad.mx/panel-tvd-eo?codigoEO='+encodeURIComponent(codigoEO)+'&compraSuperposiciones=1'}}});}
  if(m.accion==='MI_APP'&&codigoEO)wixLocation.to('https://tvd.scad.mx/?eo='+encodeURIComponent(codigoEO)+'#/inicio');
 }catch(error){if(['COMPRAR_RTMPS','COMPRAR_CANALES','COMPRAR_SUPERPOSICIONES','COMPRAR_PROGRAMACION','COMPRAR_AUDIENCIA','COMPRAR_CATALOGO','CONECTAR_YOUTUBE','MIS_SUSCRIPCIONES'].includes(m.accion)){avisoCatalogo(String(error?.message||'No se pudo completar la operación.'));return;}enviar({estado:'ERROR',mensaje:m.accion==='SALIR'?'No se pudo cerrar la sesión. Intenta nuevamente.':'No se pudo completar el acceso. Intenta nuevamente.'});}finally{ocupado=false;}
}
$w.onReady(function(){
 panel=$w('#htmlPanel');codigoEO=String(wixLocation.query.codigoEO||wixLocation.query.eo||'').trim().toUpperCase();
 const oauthState=String(wixLocation.query.state||'');const oauthEO=/^tvdc_(EO\d{3,})_/.exec(oauthState);if(oauthEO)codigoEO=oauthEO[1];
 panel.onMessage(async({data:m})=>{
  if(!m||m.version!==VERSION)return;
  if(m.tipo==='TVD_EO_LISTO'){listo=true;panel.postMessage({tipo:'TVD_EO_ESTADO',...ultimo});return;}
  if(m.tipo==='TVD_EO_ACCION'){await accion(m);return;}
  if(m.tipo!=='TVD_EO_CMD'||!METODOS.includes(m.metodo)||typeof m.id!=='string'||m.id.length>80)return;
  const turno=revision,eo=codigoEO;
  try{
   if(ultimo.estado!=='AUTORIZADO'||!eo)throw new Error('NO_AUTORIZADO');
   const data=await tvdEOEjecutar({codigoEO:eo,metodo:m.metodo,args:Array.isArray(m.args)?m.args:[]});
   if(turno===revision)panel.postMessage({tipo:'TVD_EO_RESP',version:VERSION,id:m.id,ok:true,data});
  }catch(error){if(turno===revision){panel.postMessage({tipo:'TVD_EO_RESP',version:VERSION,id:m.id,ok:false,error:String(error?.message||'ERROR')});if(['SUSCRIPCION_NO_VIGENTE','NO_AUTORIZADO_EO','NO_LOGIN'].includes(String(error?.message)))await resolver(eo);}}
 });
 $w('#seccPanel').expand();resolver().then(async()=>{
 if(wixLocation.query.compraCanales==='1'&&ultimo.estado==='AUTORIZADO'){
  avisoCatalogo('Verificando contratación de TVD Canales…');
 }
 if(wixLocation.query.compraRTMPS==='1'&&ultimo.estado==='AUTORIZADO'){
  try{const compra=await tvdEOEjecutar({codigoEO,metodo:'rtmpsCompraEstado'});avisoCatalogo(compra.habilitado?'Salida RTMPS contratada.':compra.estado||'La compra se está verificando.');}
  catch(error){avisoCatalogo(String(error?.message||'No se pudo verificar la compra RTMPS.'));}
 }
 if(wixLocation.query.compraSuperposiciones==='1'&&ultimo.estado==='AUTORIZADO'){
  try{const compra=await tvdEOEjecutar({codigoEO,metodo:'superposicionesCompraEstado'});avisoCatalogo(compra.habilitado?'Superposiciones contratado.':'La compra se está verificando.');}
  catch(error){avisoCatalogo(String(error?.message||'No se pudo verificar la compra.'));}
 }
 if(wixLocation.query.compraProgramacion==='1'&&ultimo.estado==='AUTORIZADO'){
  try{const compra=await tvdEOEjecutar({codigoEO,metodo:'programacionCompraEstado'});avisoCatalogo(compra.vigente?'Programación contratada.':'La compra se está verificando.');}
  catch(error){avisoCatalogo(String(error?.message||'No se pudo verificar la compra.'));}
 }
 if(!oauthEO||ultimo.estado!=='AUTORIZADO')return;try{await tvdEOEjecutar({codigoEO,metodo:'catalogoYTCompletar',args:[{state:oauthState,code:String(wixLocation.query.code||'')}]});wixLocation.to('https://www.scad.mx/panel-tvd-eo?eo='+encodeURIComponent(codigoEO));}catch(error){avisoCatalogo(String(error?.message||'No se pudo conectar YouTube.'),'catalogo');}});
 authentication.onLogin(()=>resolver());
});

