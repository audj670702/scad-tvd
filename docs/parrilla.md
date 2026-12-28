# TVD · Parrilla de programación y fuentes de contenido

**Actualización documental:** 28-12-2026 · **APP:** TVD · **Módulo:** Panel TVD EO / Parrilla de programación.

## 1. Premisa funcional

La parrilla es una secuencia ordenada de contenidos de un canal propio. Cada fila puede tener una fuente distinta; no se exige que toda la parrilla utilice un mismo origen. Se pueden combinar las fuentes habilitadas, repetir contenidos, reordenarlos y decidir qué filas están activas. En canales digitales la revisión activa de la parrilla rige la transmisión y la programación pública; el VPS ejecuta la señal, no define una parrilla alternativa.

## 2. Fuentes disponibles

| Fuente en el editor | Comportamiento y condiciones |
|---|---|
| Video de YouTube | URL del video, título y duración válida. |
| Playlist de YouTube | Enlace a la playlist. El sistema consulta sus videos y calcula la duración total; requiere contenido disponible. |
| Playlist de mi empresa | Playlist propia con duración activa válida; conserva la referencia a la playlist. |
| Catálogo | Selección de videos disponibles del catálogo de la EO; utiliza la URL de YouTube y sus metadatos/duración, sin duplicar el archivo audiovisual. Requiere la suscripción vigente al complemento Catálogo para consultar o importar desde él. |
| Videos del canal (Google Drive) | Selección de videos previamente cargados y registrados para ese canal y EO. Los metadatos y la duración proceden de su registro; no se introduce una URL arbitraria de Drive como video de YouTube. En la versión revisada está habilitada únicamente para CH02 digital (tipo VPS, canal propio editable). |

La carga a Drive se inicia desde la gestión del canal: programa, título de emisión, reseña y archivo de video. Requiere conexión de almacenamiento disponible. Cargar un archivo no equivale a incorporarlo a una parrilla; se selecciona posteriormente desde **Videos del canal**. La disponibilidad de la fuente Drive para otros canales no debe asumirse.

En canales virtuales se admite la edición de parrilla con las fuentes disponibles para ese tipo de canal, sin Drive. Si un canal virtual aún tiene asignada directamente una playlist, debe habilitarse expresamente **Editar parrilla**; el proceso conserva la fuente vigente y su ancla temporal antes de permitir agregar otras filas. No confundir esta modalidad con una transmisión digital VPS.

Ejemplo ilustrativo de una secuencia válida en CH02: video del Catálogo → video del canal en Drive → URL de YouTube → otro video del Catálogo. El orden es decisión del administrador.

## 3. Edición, guardado y transmisión

- Desde el canal propio, abrir **Programación → Editar parrilla**. Agregar un contenido, elegir su fuente, completar o seleccionar sus datos y pulsar **Aplicar al borrador**. Repetir para los demás orígenes. Catálogo y Videos del canal disponen de selección de contenidos; el editor contempla selección múltiple según la fuente.
- En el borrador se agregan, duplican, reordenan, eliminan o activan/desactivan filas. Los cambios no se envían a transmisión al realizar cada acción; se aplican mediante **Guardar parrilla**. La visibilidad de programación pública se maneja separadamente de la activación de la fila.
- La operación de guardado envía el orden, las filas editadas, sus indicadores y la revisión base. Se validan canal, titularidad, referencias y duración; deben conservarse las filas no modificadas. No sustituir este flujo por escrituras aisladas en el CMS.
- El guardado solicita una revisión con aplicación al terminar un video, cuando esté lista. Una revisión guardada o pendiente de confirmación no equivale a una revisión ya al aire. El panel informa cuando se prepara, está lista, está en transmisión o requiere atención, según las confirmaciones disponibles.
- **Transmitir ahora** es una orden independiente sobre una fila activa; requiere confirmación del corte. En VPS se impide emitir órdenes de corte simultáneas o mientras la anterior no esté resuelta. Una orden aceptada no garantiza por sí sola la reproducción efectiva.
- El complemento Catálogo también permite enviar una selección a la parrilla de un canal propio o a una playlist propia. Ese envío directo es una operación de incorporación distinta del editor en borrador; no confundirla con **Aplicar al borrador**.

## 4. Programación pública

El complemento Programación ofrece al espectador la guía del canal, de 24 horas a 7 días según configuración, y avisos en Google Calendar. La guía debe proyectar la revisión activa, respetando contenido, orden y duraciones; el reporte del VPS permite ajustar horarios cuando corresponde a esa revisión, no seleccionar contenidos de una parrilla diferente.

La PWA consulta nuevamente la guía cada 15 segundos aproximadamente mientras el modal esté abierto (después de la consulta anterior); al cerrarlo se cancela la actualización. Los avisos de Google Calendar ya creados conservan su horario original si después se cambia la parrilla.

Ver [Programación pública · Canales digitales](https://github.com/audj670702/tvd/blob/main/docs/README.md#programación-pública--canales-digitales) para el ajuste documentado el 28-12-2026, la versión del núcleo y la validación CH02 en producción registrada allí. No duplicar esa información ni modificar la lógica operativa al actualizar esta ficha.

## 5. Referencias versionadas y continuidad

| Componente | Referencia consultada |
|---|---|
| [HTML Panel_TVD_EO](../wix/pages/Panel_TVD_EO.html) | v0.3.45 · editor de fuentes, borrador, selector y acciones de parrilla. |
| [Velo Panel_TVD_EO](../wix/pages/Panel_TVD_EO.js) | v0.2.22 · puente de operaciones; protocolo HTML/Velo 0.2.14, distinto de la versión visible. |
| [Backend tvdPanel.web.js](../wix/backend/tvdPanel.web.js) | v2.7.17 · validación de fuentes, contexto EO y guardado de revisiones. |
| [PWA monitor.js](https://github.com/audj670702/tvd/blob/main/js/monitor.js) | Consulta, representación y refresco de la guía pública. |
| Núcleo Wix `tvdNucleo.js` | v2.3.12, publicación/validación del 28-12-2026 registrada en la biblioteca de programación pública enlazada arriba. No se encontró una copia en la ruta `wix/backend/tvdNucleo.js` de este repositorio. |

**Estado de esta revisión:** análisis estático de las fuentes versionadas el 28-12-2026. El índice del repositorio registra publicación del Panel HTML/Velo/backend el 26-12-2026. No se efectuó un nuevo contraste directo de estos archivos en Wix ni una prueba de emisión combinada en VPS. La validación viva documentada de programación pública no prueba por sí sola la totalidad de combinaciones de fuentes.

Documentación exclusivamente descriptiva: no implica activación de funciones, cambio de suscripción, modificación de parrillas ni despliegue. Verificar las versiones operativas antes de intervenir. No conservar credenciales, datos de conexión ni identificadores privados de archivos en la biblioteca.
