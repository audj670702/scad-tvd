# TVD · Canales externos
Cierre de etapa inicial: 29-12-2026.

## Modelo aprobado
EXTERNO es un tercer tipo, independiente de VPS y VIRTUAL. Rango CH900–CH999; el tipo de los demás canales depende de configuración, no del número. CH00 legado no se recupera. Sintonización directa en el dispositivo desde la fuente original HTTPS, sin VPS, parrilla, almacenamiento, recodificación, titularidad EO, insignia ni complemento de pago. No consume cuota de canales propios. HUB y habilitación individual EO independientes; canal activo requerido. Gestión central y selección EO en CANALES, no como complemento comercial. HLS preferente; YOUTUBE_LIVE y EMBED sujetos a compatibilidad real. No inferir reproducción ni audiencia por carga de iframe.

## Contrato y persistencia
TVD_Canales: tipo EXTERNO, codigo CH9xx, fuenteExternaTipo (TEXT), fuenteExternaUrl (TEXT), externosEO (ARRAY de contextos), publicarHub, activo, logotipo y referenciaAutorizacion (opcional, texto HTTPS). El backend debe validar identidad, permisos, contexto y fuente; no exponer datos administrativos. La referencia es informativa, no requisito de activación. No atribuir programación propia ni superposiciones a externos. El selector EO integra propios, compartidos y externos, respetando aceptación de compartidos.
PWA: js/canales.js y js/monitor.js; v0.4.31 confirmada en main por js/config.js el 29-12-2026. Contrato público y motor descritos en README del repositorio audj670702/tvd. La versión de GitHub no acredita por sí sola despliegue.

## Inventario CMS comprobado 29-12-2026
Consulta de solo lectura Wix HTTP 200, 16 registros totales, siete EXTERNO, todos activo=true y publicarHub=true:
| Código | Nombre | Fuente |
|---|---|---|
| CH900 | DW Español | HLS |
| CH901 | France 24 Español | HLS |
| CH902 | Canal Once | HLS |
| CH903 | TV UNAM | HLS |
| CH904 | Euronews Español | HLS |
| CH905 | Canal del Congreso | HLS |
| CH906 | Naciones Unidas | EMBED |

La consulta confirma persistencia de referenciaAutorizacion en los siete registros, no la pertinencia jurídica de sus valores. No se verificó reproducción actual individual. No modificar inventario en este cierre.

## UI y reglas de documentación
Panel central: alta/edición, fuente, prueba, logotipo por URL o archivo, vista previa, indicador de proceso y resultado contextual, casillas compactas y alineadas, referencia opcional consultable. Panel EO: selector compacto con búsqueda y categorías, habilitación individual de externos, sin controles de parrilla/carga para externos. La carga de video propia corresponde a CATÁLOGO y conserva sus restricciones.
Criterio acordado: distinguir sintonización directa, retransmisión y reutilización de contenidos. No presumir prohibición por ausencia de autorización expresa ni presentar acceso público como licencia. Las referencias deben ser oficiales, accesibles y específicas; si no se localizan, dejar sin acreditar. Respetar restricciones territoriales, protección y condiciones aplicables. Las referencias genéricas previamente capturadas para CH900–904 no acreditan permiso HLS. CH905: revisar artículo 6 del Reglamento del Canal del Congreso (atribución, logotipo, derechos de terceros). CH906: referencia de inserción oficial ONU, no autorización HLS. Estas dos referencias requieren revalidación documental directa antes de afirmarlas como verificadas en biblioteca; no se comprobó aquí su contenido original.

## Estado de fuentes y pendientes
La biblioteca privada conserva versiones anteriores de backend y Panel EO; no sustituirlas por reconstrucciones. Las últimas entregas reportadas para central HTML v2.2.6 y tvdPanel.web v2.7.21, EO HTML v0.3.53, EO Velo v0.2.23, central Velo v2.3.2 y htmlGestionCanales v0.4.1 requieren contraste con los archivos efectivos Wix antes de registrar como fuentes vigentes. No se acreditó su instalación ni se ejecutaron pruebas de código en este cierre documental. Pendiente recuperar fuentes completas vigentes, prueba de guardado/logotipo, reproducción individual y regresión HUB/EO, y evaluar biblioteca Asistente IA. No ampliar catálogo hasta nueva instrucción. No intervenir VPS, CMS, señales ni publicar por este cierre.
