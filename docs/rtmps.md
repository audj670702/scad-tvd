# TVD · Salida RTMPS

## Alcance confirmado
Complemento exclusivamente para canales digitales propios (`TVD_Canales.tipo === 'VPS'`; se excluye CH00 y canales virtuales/compartidos). Se conserva el motor de señal de TVD; la retransmisión toma la señal del canal, no reproduce una fuente virtual ni modifica la parrilla.

Plan Wix **TVD Salida RTMPS**: `7c0946c4-9d61-4668-9058-2c195a1c556d`, activo en consulta comercial, MXN 399/mes, prueba 14 días. Contratación por EO mediante AdmPrincipal y validación efectiva de orden Wix. Una orden no se vincula a dos EOs. El acceso de asistencia SYS sigue el resolver vigente; no otorga derecho de compra.

## Modelo histórico recuperado
`wix/backend/tvdSalidas.js` v1.0.0: dos destinos fijos Facebook/YouTube; colección `TVD_Salidas`; ruta RTMP local derivada de `rutaHls`. FFmpeg en VPS usa copia de códecs cuando el motor y formato lo permiten. Control por modos MANUAL, TIEMPO y CONTENIDO (fin de fila), tope de seguridad y estados reales reportados por VPS.
- `get_tvdSalidas` delega en `salidasParaVps(token)`; devuelve instrucciones URL/clave únicamente al motor autenticado.
- `post_tvdSalidaEstado` delega en `registrarEstadoVps(token, datos)` para reportar estado.
- **Trabajador Python recuperado y verificado directamente en el VPS actual (KVM 2).** El contrato histórico identifica registros globalmente por destino y autoriza el token de canal de manera global; no basta para aislamiento multi-EO. Adaptar identificación por canal y destino y autenticar/autorizar el motor sin exponer claves ni sobrescribir registros de otro canal. Confirmar compatibilidad real antes de habilitar.

## Estado registrado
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
- [Trabajador exacto](../vps/opt/cfcx/bin/cfcx-salidas): SHA-256 `20994f21b87d958b7f3daedbe01f21742438efc0bfd51f42b3db9d4ed9e7cc19`. User-Agent `cfcx-salidas/1.0`. [Unidad exacta](../vps/etc/systemd/system/cfcx-salidas.service): SHA-256 `9c736c63055432111287047f8a1cfaccd82c767bbfef7f9b29ca31debc412909`. Se comprobaron archivos byte a byte con hash del VPS, sintaxis Python con AST y lectura de regreso en GitHub. `EnvironmentFile=/etc/cfcx/cfcx.env` se preserva por referencia; el archivo de entorno NO se copió, consultó ni almacenó.
- Contrato real: GET cada 3 segundos por defecto (`X-TVD-Token`), POST de estado por destino; toma RTMP local de MediaMTX y usa FFmpeg `-c copy`, salida FLV a URL/clave. Mantiene un proceso por destino fijo (Facebook y YouTube), no por canal y EO. Reconecta con espera incremental de hasta 30 segundos; cambia proceso al cambiar origen, URL, clave o sesión. En error de consulta mantiene procesos existentes. Adecuar identidad de salida, autorización, revocación y tratamiento seguro de errores de FFmpeg (pueden contener URL/clave) antes de activar el complemento. No instalar otro motor de señal; reutilizar el trabajador existente con pruebas aisladas. No se confirmó que una salida externa esté transmitiendo; el servicio activo no implica emisión.

## Continuidad
1. Recuperar HTML vigente e integrar tarjeta comercial: completado en borrador Wix v0.3.44 y repositorio privado.
2. Recuperar trabajador y unidad: completado, fuente exacta respaldada en repositorio privado. Coordinar identidad de salida y contrato de estado con el backend existente, probar sin intervenir señal actual.
3. Con las colecciones privadas ya creadas y validadas, completar operaciones de listar, guardar, iniciar, detener y estado de salidas propias por EO y canal. Reutilizar términos y motor RTMPS; verificar revocación de suscripción y seguridad de claves.
4. Prueba controlada con canal digital autorizado y destino de prueba; verificar que la parrilla, el monitor y otras salidas no cambian. Solo entonces habilitar contratación y publicar con autorización.
