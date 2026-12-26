# TVD · Salida RTMPS

## Alcance confirmado
Complemento exclusivamente para canales digitales propios (`TVD_Canales.tipo === 'VPS'`; se excluye CH00 y canales virtuales/compartidos). Se conserva el motor de señal de TVD; la retransmisión toma la señal del canal, no reproduce una fuente virtual ni modifica la parrilla.

Plan Wix **TVD Salida RTMPS**: `7c0946c4-9d61-4668-9058-2c195a1c556d`, activo en consulta comercial, MXN 399/mes, prueba 14 días. Contratación por EO mediante AdmPrincipal y validación efectiva de orden Wix. Una orden no se vincula a dos EOs. El acceso de asistencia SYS sigue el resolver vigente; no otorga derecho de compra.

## Modelo histórico recuperado
`wix/backend/tvdSalidas.js` v1.0.0: dos destinos fijos Facebook/YouTube; colección `TVD_Salidas`; ruta RTMP local derivada de `rutaHls`. FFmpeg en VPS usa copia de códecs cuando el motor y formato lo permiten. Control por modos MANUAL, TIEMPO y CONTENIDO (fin de fila), tope de seguridad y estados reales reportados por VPS.
- `get_tvdSalidas` delega en `salidasParaVps(token)`; devuelve instrucciones URL/clave únicamente al motor autenticado.
- `post_tvdSalidaEstado` delega en `registrarEstadoVps(token, datos)` para reportar estado.
- **Trabajador Python recuperado y verificado directamente en el VPS actual (KVM 2).** El contrato histórico identifica registros globalmente por destino y autoriza el token de canal de manera global; no basta para aislamiento multi-EO. Adaptar identificación por canal y destino y autenticar/autorizar el motor sin exponer claves ni sobrescribir registros de otro canal. Confirmar compatibilidad real antes de habilitar.

## Estado previo a la adaptación (histórico)
| Capa | Versión / estado |
|---|---|
| Backend Panel EO | v2.7.15 borrador en editor Wix; guarda integración comercial y métodos `rtmpsCompraEstado`, `rtmpsCompraPreparar`, `rtmpsCompraVincular`, `rtmpsEstado` (no publicados). |
| Velo Panel EO | v0.2.21 borrador en editor Wix; puente RPC, preparación y verificación de compra. Protocolo del mensaje HTML permanece 0.2.14 para compatibilidad. |
| Motor recuperado | v1.0.0, sin modificación. |
| HTML Panel EO | v0.3.44 borrador guardado y verificado por reapertura en Wix. Tarjeta Salida RTMPS en Complementos, consulta de elegibilidad y contratación por EO. Fuente v0.3.43 original preservada en historial Git; no publicado. |
| CMS | `TVD_Salidas` existente; sin modificación. `TVD_RtmpsConfig` y `TVD_RtmpsSuscripciones` creadas y verificadas por API Wix, revisión 1, permisos ADMIN. |
| VPS | Hostinger KVM 2 (`srv2056985.hstgr.cloud`, IPv4 `179.236.73.245`), Ubuntu 24.04 LTS. `cfcx-salidas.service` activo, habilitado; trabajador y unidad exactos recuperados. No se verificaron emisiones a destinos externos ni se modificaron procesos. |

El interruptor interno `RTMPS_MOTOR_VALIDADO=false` impide compra/activación desde el Panel durante preparación. No es una configuración de usuario. No cambiar a true hasta terminar interfaz, CMS, aislamiento del motor y pruebas operativas.

### Colecciones comerciales creadas y verificadas (25-12-2026, CDMX)
Permisos CMS verificados: read, insert, update y remove = ADMIN. Se crearon colecciones vacías, sin escribir órdenes ni credenciales. Los cuatro campos de cada colección coinciden con el patrón de TVD Audiencia.
- `TVD_RtmpsConfig`: _id EO; eoId, compraMemberId, compraToken (hash, no token original), compraDesde (fecha y hora).
- `TVD_RtmpsSuscripciones`: _id orden Wix; eoId, buyerMemberId, planId y vinculadoEn (fecha y hora).
- `TVD_Salidas`: reutilizar la colección existente y su lógica; definir identidad por canal/destino conforme al contrato verificado del VPS antes de escribir nuevos registros. No recuperar ni registrar filas de CMS con claves de transmisión en GitHub.

### Interfaz comercial integrada (25-12-2026, CDMX)
- HTML v0.3.44: tarjeta en Complementos, compatible con el puente Velo; consulta estado al cargar/actualizar y reinicia el estado al cambiar de contexto. Adquirir, Iniciar prueba sin costo y Contratar sujetos a elegibilidad y validación del motor; mientras el interruptor es falso, no permite compra. Verificar disponibilidad y, cuando proceda, Ver suscripción.
- No se agregaron controles de emisión ni edición de claves: requieren el contrato del VPS verificado y el aislamiento operativo. Se conserva el diseño, navegación y funciones existentes.
- Fuente idéntica al borrador guardado: `wix/pages/Panel_TVD_EO.html`. Base exacta v0.3.43 en commit `99b9a9d502cc0a514288611392d7d45e77137778`; v0.3.44 en `6fcbbb05ab96e6e59e3b54c61fd512ef6a363868`.

### Validaciones efectuadas
Node `--check` sobre ambos archivos intervenidos; prueba aislada de elegibilidad, canal digital propio, exclusión virtual/CH00 y EO diferente, rechazo de compra mientras el motor no esté validado y exigencia de suscripción base. Lectura de regreso de ambos archivos en Wix coincide con el borrador. Se verificaron los esquemas y los permisos de las dos colecciones nuevas por consulta Wix tras crearlas; `TVD_Salidas` conserva su esquema y revisión. Se comprobó sintaxis de los siete scripts del HTML, unicidad de los cinco IDs nuevos y en prueba aislada los controles bloqueados cuando el motor no está validado o el canal no es elegible, habilitación únicamente en estado permitido simulado y bloqueo tras reinicio de contexto. El componente HTML se volvió a abrir tras actualizarlo: texto íntegro idéntico al archivo del repositorio (379659 caracteres). No se verificó la interfaz autenticada en producción ni se ejecutó compra, prueba real de transmisión o publicación.

### Identidad del VPS de señal (25-12-2026, CDMX)
Verificada contra Hostinger hPanel y registro DNS A de `tvdigital.scad.mx`: `179.236.73.245` coincide con KVM 2 `srv2056985.hstgr.cloud`. El catálogo público `https://www.scad.mx/_functions/tvdCanales?hub=1` devuelve rutas HLS del dominio `tvdigital.scad.mx`; por ello corresponde al VPS actual de distribución de señal TVD. El KVM 1 no coincide con ese registro DNS; no se infiere su función ni si conserva código histórico. Se accedió posteriormente a la consola de ambos servidores exclusivamente para lectura; hallazgos abajo.

### Recuperación de fuente histórica en VPS (25-12-2026, CDMX)

- **63 (`srv1880063.hstgr.cloud`, KVM 1, `2.25.96.104`):** responsable indica que no se renovará; hPanel confirma vencimiento 04-01-2027 y renovación automática desactivada. En consola se identificó `/opt/revista-vps` y FFmpeg. No apareció el trabajador TVD en las rutas de aplicación usuales (`/opt`, `/usr/local`, `/etc/systemd/system`, `/srv`, `/home`, `/var/www`, `/root`) ni en búsquedas de `tvdSalidas`, `tvdSalidaEstado` o `rtmps://`; tampoco servicios de TVD/CFCX. Hay copias automáticas del 11, 18 y 25-12-2026, cuyo contenido no se inspeccionó. No restaurar ni renovar por esta tarea.
- **85 (`srv2056985.hstgr.cloud`, KVM 2):** existencia y estado comprobados: `/opt/cfcx/bin/cfcx-salidas` (Python 188 líneas, 7579 bytes), `cfcx-salidas.service` activo/running y habilitado, unidad `/etc/systemd/system/cfcx-salidas.service` (429 bytes). Copia original `/root/cfcx-parche/salidas/cfcx-salidas` idéntica al instalado; paquete `/root/cfcx-parche/salidas/salidas.tgz` contiene el script y la unidad. No se consultaron variables efectivas ni claves ni estados de destinos.
- [Trabajador exacto v1.0 (historial Git)](https://github.com/audj670702/scad-tvd/blob/main/vps/opt/cfcx/bin/cfcx-salidas) (la versión actual de la biblioteca es v1.1; recuperar v1.0 por su hash histórico): SHA-256 `20994f21b87d958b7f3daedbe01f21742438efc0bfd51f42b3db9d4ed9e7cc19`. User-Agent `cfcx-salidas/1.0`. [Unidad exacta](../vps/etc/systemd/system/cfcx-salidas.service): SHA-256 `9c736c63055432111287047f8a1cfaccd82c767bbfef7f9b29ca31debc412909`. Se comprobaron archivos byte a byte con hash del VPS, sintaxis Python con AST y lectura de regreso en GitHub. `EnvironmentFile=/etc/cfcx/cfcx.env` se preserva por referencia; el archivo de entorno NO se copió, consultó ni almacenó.
- Contrato real: GET cada 3 segundos por defecto (`X-TVD-Token`), POST de estado por destino; toma RTMP local de MediaMTX y usa FFmpeg `-c copy`, salida FLV a URL/clave. Mantiene un proceso por destino fijo (Facebook y YouTube), no por canal y EO. Reconecta con espera incremental de hasta 30 segundos; cambia proceso al cambiar origen, URL, clave o sesión. En error de consulta mantiene procesos existentes. Adecuar identidad de salida, autorización, revocación y tratamiento seguro de errores de FFmpeg (pueden contener URL/clave) antes de activar el complemento. No instalar otro motor de señal; reutilizar el trabajador existente con pruebas aisladas. No se confirmó que una salida externa esté transmitiendo; el servicio activo no implica emisión.

## Continuidad anterior (histórico)
1. Recuperar HTML vigente e integrar tarjeta comercial: completado en borrador Wix v0.3.44 y repositorio privado.
2. Recuperar trabajador y unidad: completado, fuente exacta respaldada en repositorio privado. Coordinar identidad de salida y contrato de estado con el backend existente, probar sin intervenir señal actual.
3. Con las colecciones privadas ya creadas y validadas, completar operaciones de listar, guardar, iniciar, detener y estado de salidas propias por EO y canal. Reutilizar términos y motor RTMPS; verificar revocación de suscripción y seguridad de claves.
4. Prueba controlada con canal digital autorizado y destino de prueba; verificar que la parrilla, el monitor y otras salidas no cambian. Solo entonces habilitar contratación y publicar con autorización.

## Adaptación EO, protocolo v2 (25-12-2026 CDMX)

**Estado de preparación (histórico, 26-12-2026 CDMX):** los cuatro archivos se guardaron y verificaron como borrador Wix. La publicación y despliegue posterior se registran en la sección final. El interruptor sigue en falso hasta validar una emisión real.

| Fuente | Versión en GitHub | Estado verificado actual |
|---|---|---|
| `wix/backend/tvdSalidas.js` | 1.1.0 | Borrador Wix v1.1.0, no publicado |
| `wix/backend/tvdPanel.web.js` | 2.7.16 | Borrador Wix v2.7.16, no publicado |
| `wix/pages/Panel_TVD_EO.js` | 0.2.22 | Borrador Wix v0.2.22, no publicado |
| `wix/pages/Panel_TVD_EO.html` | 0.3.45 | Borrador Wix v0.3.45, no publicado |
| `vps/opt/cfcx/bin/cfcx-salidas` | 1.1, protocolo opcional v2 | VPS 85, v1.0 activo |

- **CMS realizado:** colección privada `TVD_Salidas` ampliada aditivamente (revisión 18), sin alterar registros existentes ni sus permisos ADMIN. Campos: tipoRegistro, eoId, canalRegistroId, sesionId, topeSeg, modo, terminoEn, filaId, filaTitulo, filaVista, iniciadaEn, motivoFin, finalizadaEn, estadoVps, errorVps, desdeVps, reportadoVps. Identidad determinista de registros `EO_CFG`, `EO_CTRL`, `EO_EST` por EO, canal, destino. Las filas históricas no tienen eoId y se procesan por contrato v1.
- **Panel EO:** listar, guardar, iniciar y detener (`rtmpsListar`, `rtmpsGuardar`, `rtmpsIniciar`, `rtmpsDetener`), propietario y canal digital elegible, plan complementario y suscripción base vigentes. Interfaz de gestión por canal, dos destinos, modos manual, tiempo y fin de contenido. No devolver clave al cliente. Solamente URLs RTMPS de los endpoints aprobados de Facebook/YouTube y fuentes del VPS TVD actual. Los estados dependen del reporte del proceso, no garantizan recepción externa.
- **Motor:** conserva por defecto protocolo v1; v2 se selecciona explícitamente con `TVD_RTMPS_PROTOCOLO=2` y token dedicado `TVD_RTMPS_MOTOR_TOKEN` (variable de entorno VPS y secreto Wix del mismo nombre). No se creó ni leyó dicho secreto. El mismo trabajador usa FFmpeg y MediaMTX; procesos independientes por salida/sesión, copia de códecs, estado por progreso del proceso, vigilancia de permiso de corta duración y caducidad de autorización (20 s; caché comercial 15 s). V1 no accede a las nuevas filas. No se cambia el servicio systemd ni el motor principal. El modo v2 no procesa destinos históricos v1: confirmar que no haya salidas externas históricas activas antes de cambiar.
- **Pruebas aisladas:** `node --test tests/rtmps-comercial.test.mjs tests/rtmps-eo.test.mjs` y `python3 tests/test_cfcx_salidas.py`, 2 suites Node y 3 casos Python aprobados; validación sintáctica JS/HTML/Python. Simulan CMS, permisos, red, proceso y reporte; no son prueba de emisión real ni del editor Wix. Se verificaron los hashes Git de los ocho archivos contra el código probado localmente.

### Siguiente intervención
1. Los cuatro archivos ya se aplicaron y releyeron como borrador Wix; se contrastaron huellas normalizadas LF contra GitHub. HTML v0.3.45 visible en el editor y contenido completo de 391065 caracteres nuevamente leído. Velo y ambos backends recuperados tras reabrir editor. No se ejecutó compilación completa Wix, publicación ni prueba de usuario autenticado. Mantener interruptor falso. Próximo: validar compilación; con autorización, publicar el código compatible, verificar señal principal y contrato v1.
2. Preparar secreto dedicado por mecanismo seguro y configuración v2, conservar copia rollback v1 y confirmar ausencia de salidas históricas activas. Con autorización, instalar el trabajador en VPS 85 y reiniciar únicamente el servicio de salidas. Nunca tocar el VPS 63 ni reiniciar la señal principal.
3. Autorizar prueba con EO y canal digital propio, destino/clave de prueba configurados de forma protegida. Verificar arranque, recepción externa, estado, parada, expiración y continuidad HLS/parrilla. No abrir compra comercial hasta validación funcional del motor y autorización de publicación.


## Despliegue controlado autorizado (26-12-2026 CDMX, ~09:50)

**Estado actual:** Wix publicado, trabajador v1.1 instalado y activo en VPS 85 con protocolo 2. Puesta a punto técnica validada sin emitir externamente. `RTMPS_MOTOR_VALIDADO=false` permanece sin cambio; el complemento no admite contratación ni inicio de salida todavía.

- Wix Studio: vista previa autenticada como administrador, EO Canal Foro CX, CH02; HTML 0.3.45, Velo 0.2.22, backend Panel 2.7.16 y Salidas 1.1.0. La consola anunció ejecución de masterPage y Panel_TVD_EO, sin errores observados; en Complementos, tarjeta TVD Salida RTMPS mostró «Pendiente de validar el motor RTMPS». Publicación autorizada mediante API oficial (HTTP 200). Revisión en URL pública https://www.scad.mx/panel-tvd-eo: acceso Foro CX y CH02 correctos, versión 0.3.45 y tarjeta bloqueada visibles. No se ejecutó compra ni se registró una orden.
- Hostinger: srv2056985, KVM 2, 179.236.73.245. Antes del cambio versión v1.0 y unidad coincidían con las huellas registradas; servicio activo, cero procesos hijos. GET histórico HTTP 200, dos destinos históricos, cero activos; revinculación de credenciales existente innecesaria. Se comprobó de nuevo justo antes de intervenir que no hubiese salidas activas.
- Se respaldó el trabajador y unidad histórica en `/root/tvd-rtmps-v1.1.ZKabQb/` (archivos `cfcx-salidas.v1.0` y `cfcx-salidas.service.v1.0`), SHA-256 histórico comprobado. Trabajador v1.1 de GitHub: blob `d4b37556fb6c8598dd1cd5002db1ca0f528f1b0a`, SHA-256 `5ebf519e3e8fb1ea66d9e44b04e5b42032e0e8eb771c14688be2a390e97b5f84`, 19773 bytes, sintaxis Python AST validada antes de instalar. Hash efectivo del archivo instalado coincide.
- Se creó un secreto dedicado aleatorio `TVD_RTMPS_MOTOR_TOKEN` mediante Wix Secrets Manager; se configuró exclusivamente en `/etc/cfcx/rtmps-eo.env` (root:root, 0600), junto con `TVD_RTMPS_PROTOCOLO=2`, mediante entrada sin eco. No se modificó `/etc/cfcx/cfcx.env`. Se retiró la copia temporal del secreto tras comprobar que coincidía; valor no registrado en GitHub ni documentación. Se añadió [drop-in de systemd](../vps/etc/systemd/system/cfcx-salidas.service.d/90-tvd-rtmps-eo.conf) sólo para el servicio de salidas. Unidad original intacta.
- Preflight en servidor con credencial v2: HTTP 200, ok=true, protocolo 2, habilitado=false, 0 salidas; legado HTTP 200, ok=true, 2 salidas; credencial inválida ok=false, 0 salidas. Tras sustituir el trabajador y reiniciar sólo `cfcx-salidas.service`, estado active/running, PID 2886355, NRestarts=0. Se ejecutó una sonda de sólo lectura del código instalado con usuario cfcx y el entorno efectivo: protocolo 2, bloqueado, cero salidas; cero procesos hijos.
- Continuidad verificada antes/después: HLS CH02 HTTP 200, manifiesto maestro correcto, playlist de medios HTTP 200 con 7 segmentos; MediaMTX PID 701 y `cfcx-motor-prueba.service` (Liquidsoap) PID 2884173 se conservaron activos sin reinicio, así como las demás unidades no intervenidas. No se intervino VPS 63 ni se modificó parrilla. La comprobación de HLS no demuestra por sí sola recepción audiovisual en destino externo.

### Reversión local si fuera necesaria
No necesaria al cierre. Restaurar copia v1.0 desde la ruta de respaldo, retirar únicamente el drop-in 90-tvd-rtmps-eo.conf y el archivo de entorno dedicado (preservar la credencial en el almacén autorizado si se mantiene el desarrollo), daemon-reload y restart únicamente cfcx-salidas.service. No tocar los otros servicios ni publicar cambios adicionales sin autorización.

### Pendiente operativo
Prueba de emisión controlada con EO/canal digital propio, destino de prueba y clave ingresada por mecanismo protegido. Definir autorización puntual para prueba (sin desbloquear compra general ni permitir otras EOs), comprobar que el proveedor recibe audio/video, que el estado, fin y revocación funcionan y que HLS sigue operativo. Requerir autorización explícita para habilitar el complemento comercial después de probarlo.


## 26-12-2026 — Activación piloto comercial CH02

A solicitud del titular se publicó la habilitación de la tarjeta **TVD Salida RTMPS** en Complementos para Canal Foro CX (EO017 / CH02), manteniendo `RTMPS_MOTOR_VALIDADO=false` para la apertura general. El piloto valida la EO por ID CMS, estado y tipo de aplicación, y limita la operación y la autorización del trabajador a CH02 digital propio. No se altera la política de contratación por AdmPrincipal ni la verificación de suscripción base y complemento.

- Backends publicados: `tvdSalidas.js` v1.1.1 y `tvdPanel.web.js` v2.7.17. Velo v0.2.22 y HTML v0.3.45 sin cambios.
- Pruebas Node: simulación del piloto, otras EO bloqueadas, rol titular y aislamiento de registros/leases; 3 pruebas aprobadas. Sintaxis JS conforme. Los dos archivos fueron comparados íntegramente con su base en Wix y con el código modificado.
- Vista previa: asistencia SYS puede consultar «Sin contratar» pero no contratar. Publicación Wix HTTP 200; en producción, Foro CX → Complementos muestra los botones «Contratar», «Adquirir» e «Iniciar prueba sin costo» habilitados para la sesión titular.
- No se contrató un plan ni se configuró/inició una salida externa; el titular hará la prueba. No se intervino el VPS ni el trabajador instalado. No se habilitan otras EO hasta validar la emisión real.
