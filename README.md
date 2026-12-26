# SCaD · TV Digital (TVD) · Biblioteca privada

Biblioteca técnica y de código no público de TVD. El cliente PWA público permanece en [audj670702/tvd](https://github.com/audj670702/tvd). Esta biblioteca no constituye un despliegue automático a Wix ni al VPS.

## Antes de intervenir

Consultar [AGENTS.md](AGENTS.md), las [premisas generales SYS](https://github.com/audj670702/scad-sys/blob/main/AGENTS.md) y la documentación del módulo. Contrastar la versión en repositorio con la efectiva en el entorno a intervenir.

## Índice inicial

| Fuente | Versión y estado verificado |
|---|---|
| [wix/backend/tvdPanel.web.js](wix/backend/tvdPanel.web.js) | v2.7.16 preparado en GitHub; Wix borrador v2.7.15 no publicado. |
| [wix/pages/Panel_TVD_EO.js](wix/pages/Panel_TVD_EO.js) | v0.2.22 preparado en GitHub; Wix borrador v0.2.21 no publicado. |
| [wix/pages/Panel_TVD_EO.html](wix/pages/Panel_TVD_EO.html) | v0.3.45 preparado en GitHub; Wix borrador v0.3.44 guardado y verificado. |
| [wix/backend/tvdSalidas.js](wix/backend/tvdSalidas.js) | v1.1.0 preparado en GitHub; Wix v1.0.0 histórico. |
| [wix/backend/tvdSuperposiciones.js](wix/backend/tvdSuperposiciones.js) | v0.1.0: recuperado del editor Wix, referencia del patrón de complementos. |
| [vps/opt/cfcx/bin/cfcx-salidas](vps/opt/cfcx/bin/cfcx-salidas) | v1.1 preparado en GitHub; fuente exacta v1.0 vigente en VPS 85 recuperable en historial; servicio activo, sin cambios. |
| [vps/etc/systemd/system/cfcx-salidas.service](vps/etc/systemd/system/cfcx-salidas.service) | Unidad systemd exacta del VPS vigente, guardada sin archivos de entorno ni secretos. |
| [Pruebas RTMPS](tests/) | Simulaciones Node/Python verificadas; no equivalen a emisión real. |
| [Salida RTMPS](docs/rtmps.md) | Alcance, contrato, avance y pasos pendientes. |

Fuentes relevantes de Wix verificadas el 25-12-2026 (hora CDMX); no equivalen a una comprobación de publicación. La biblioteca se ampliará incrementalmente con fuentes internas vigentes, evitando múltiples copias y usando el historial de Git para recuperar versiones.
