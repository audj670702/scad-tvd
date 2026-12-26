# TVD · Salida RTMPS

## Alcance confirmado
Complemento exclusivamente para canales digitales propios (`TVD_Canales.tipo === 'VPS'`; se excluye CH00 y canales virtuales/compartidos). Se conserva el motor de señal de TVD; la retransmisión toma la señal del canal, no reproduce una fuente virtual ni modifica la parrilla.

Plan Wix **TVD Salida RTMPS**: `7c0946c4-9d61-4668-9058-2c195a1c556d`, activo en consulta comercial, MXN 399/mes, prueba 14 días. Contratación por EO mediante AdmPrincipal y validación efectiva de orden Wix. Una orden no se vincula a dos EOs. El acceso de asistencia SYS sigue el resolver vigente; no otorga derecho de compra.

## Modelo histórico recuperado
`wix/backend/tvdSalidas.js` v1.0.0: dos destinos fijos Facebook/YouTube; colección `TVD_Salidas`; ruta RTMP local derivada de `rutaHls`. FFmpeg en VPS usa copia de códecs cuando el motor y formato lo permiten. Control por modos MANUAL, TIEMPO y CONTENIDO (fin de fila), tope de seguridad y estados reales reportados por VPS.
- `get_tvdSalidas` delega en `salidasParaVps(token)`; devuelve instrucciones URL/clave únicamente al motor autenticado.
- `post_tvdSalidaEstado` delega en `registrarEstadoVps(token, datos)` para reportar estado.
- **No se ha confirmado el script ejecutado actualmente en VPS.** El contrato histórico identifica registros globalmente por destino y autoriza el token de canal de manera global; no basta para aislamiento multi-EO. Adaptar identificación por canal y destino y autenticar/autorizar el motor sin exponer claves ni sobrescribir registros de otro canal. Confirmar compatibilidad real antes de habilitar.

## Estado registrado
| Capa | Versión / estado |
|---|---|
| Backend Panel EO | v2.7.15 borrador en editor Wix; guarda integración comercial y métodos `rtmpsCompraEstado`, `rtmpsCompraPreparar`, `rtmpsCompraVincular`, `rtmpsEstado` (no publicados). |
| Velo Panel EO | v0.2.21 borrador en editor Wix; puente RPC, preparación y verificación de compra. Protocolo del mensaje HTML permanece 0.2.14 para compatibilidad. |
| Motor recuperado | v1.0.0, sin modificación. |
| HTML Panel EO | v0.3.44 borrador guardado y verificado por reapertura en Wix. Tarjeta Salida RTMPS en Complementos, consulta de elegibilidad y contratación por EO. Fuente v0.3.43 original preservada en historial Git; no publicado. |
| CMS | `TVD_Salidas` existente; sin modificación. `TVD_RtmpsConfig` y `TVD_RtmpsSuscripciones` creadas y verificadas por API Wix, revisión 1, permisos ADMIN. |
| VPS | Hostinger KVM 2 (`srv2056985.hstgr.cloud`, IPv4 `179.236.73.245`), Ubuntu 24.04 LTS, en ejecución. Motor RTMPS pendiente de recuperar/verificar; sin intervención. |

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
Verificada contra Hostinger hPanel y registro DNS A de `tvdigital.scad.mx`: `179.236.73.245` coincide con KVM 2 `srv2056985.hstgr.cloud`. El catálogo público `https://www.scad.mx/_functions/tvdCanales?hub=1` devuelve rutas HLS del dominio `tvdigital.scad.mx`; por ello corresponde al VPS actual de distribución de señal TVD. El KVM 1 no coincide con ese registro DNS; no se infiere su función ni si conserva código histórico. No se accedió a la consola ni se modificaron procesos. La ubicación y existencia del worker de retransmisión en ese servidor aún requieren verificación directa.

## Continuidad
1. Recuperar HTML vigente e integrar tarjeta comercial: completado en borrador Wix v0.3.44 y repositorio privado.
2. Recuperar script y configuración de retransmisión vigentes en VPS (sin secretos). Coordinar identidad de salida y contrato de estado con el backend existente, probar sin intervenir señal actual.
3. Con las colecciones privadas ya creadas y validadas, completar operaciones de listar, guardar, iniciar, detener y estado de salidas propias por EO y canal. Reutilizar términos y motor RTMPS; verificar revocación de suscripción y seguridad de claves.
4. Prueba controlada con canal digital autorizado y destino de prueba; verificar que la parrilla, el monitor y otras salidas no cambian. Solo entonces habilitar contratación y publicar con autorización.
