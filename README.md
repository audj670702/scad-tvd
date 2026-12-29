# SCaD · TV Digital (TVD) · Biblioteca privada

Biblioteca técnica y de código no público de TVD. El cliente PWA público permanece en [audj670702/tvd](https://github.com/audj670702/tvd). Esta biblioteca no constituye un despliegue automático a Wix ni al VPS.

## Antes de intervenir

Consultar [AGENTS.md](AGENTS.md), las [premisas generales SYS](https://github.com/audj670702/scad-sys/blob/main/AGENTS.md) y la documentación del módulo. Contrastar la versión en repositorio con la efectiva en el entorno a intervenir.

## Canales externos

[Cierre de etapa inicial · 29-12-2026](docs/canales-externos.md): modelo, contrato CMS, inventario de siete canales activos HUB, criterios de uso y pendientes de contraste de fuentes Wix.

## Índice inicial

| Fuente | Versión y estado verificado |
|---|---|
| [wix/backend/tvdPanel.web.js](wix/backend/tvdPanel.web.js) | v2.7.17 publicado y verificado el 26-12-2026 (piloto Foro CX/CH02; apertura general bloqueada). |
| [wix/pages/Panel_TVD_EO.js](wix/pages/Panel_TVD_EO.js) | v0.2.22 publicado y verificado el 26-12-2026 (módulo bloqueado hasta prueba de emisión). |
| [wix/pages/Panel_TVD_EO.html](wix/pages/Panel_TVD_EO.html) | v0.3.45 publicado y verificado el 26-12-2026 (tarjeta habilitada en piloto por backend). |
| [wix/backend/tvdSalidas.js](wix/backend/tvdSalidas.js) | v1.1.1 publicado y verificado el 26-12-2026 (piloto Foro CX/CH02; apertura general bloqueada). |
| [wix/backend/tvdSuperposiciones.js](wix/backend/tvdSuperposiciones.js) | v0.1.0: recuperado del editor Wix, referencia del patrón de complementos. |
| [vps/opt/cfcx/bin/cfcx-salidas](vps/opt/cfcx/bin/cfcx-salidas) | v1.1 instalado y activo en VPS 85, protocolo 2; autenticación comprobada, bloqueo comercial vigente. Fuente v1.0 respaldada. |
| [vps/etc/systemd/system/cfcx-salidas.service](vps/etc/systemd/system/cfcx-salidas.service) | Unidad systemd exacta del VPS vigente, guardada sin archivos de entorno ni secretos. |
| [Drop-in RTMPS v2](vps/etc/systemd/system/cfcx-salidas.service.d/90-tvd-rtmps-eo.conf) | Configuración de entorno aislado del servicio, sin valor de secreto. |
| [Pruebas RTMPS](tests/) | Simulaciones Node/Python verificadas; no equivalen a emisión real. |
| [Salida RTMPS](docs/rtmps.md) | Alcance, contrato, avance y pasos pendientes. |
| [Parrilla de programación y fuentes](docs/parrilla.md) | Revisión documental 28-12-2026: fuentes combinables, alcance Drive CH02, flujo de revisiones y vínculo con Programación pública. |

Wix publicado y VPS 85 actualizado el 26-12-2026 (hora CDMX), según verificaciones de la documentación técnica. La biblioteca se ampliará incrementalmente con fuentes internas vigentes, evitando múltiples copias y usando el historial de Git para recuperar versiones.
