# Tareas de la web

## Fase 1 · Diagnóstico y limpieza

- [x] Revisar requisitos, rutas, enlaces, dependencias web y páginas con datos de demostración.
- [x] Centralizar la validación de sesión y rol mediante `GET /auth/perfil` para Cliente, Administrador y Gerente en web.
- [x] Quitar enlaces de demostración del acceso y datos ficticios de Buques, Puertos, Viajes, Usuarios, Flota y Alertas. Las rutas muestran la integración pendiente. Alertas enlaza al resumen operativo, que ya consulta incidentes.
- [x] Eliminar plantillas, estilos y adaptador de demostración sin uso. Conservar ECharts, pdfmake y ExcelJS, usados en gráficas y exportaciones existentes.

| Rol | Entrada web | Destinos |
| --- | --- | --- |
| Público | `/servicios` | `/login`, `/rutas-maritimas`, `/seguimiento-maritimo`, `/preparar-embarque`, `/operacion-de-flota`, `/contenedores`, `/privacidad` |
| Cliente | `/portal-cliente` | Resumen, `envios`, `envios/:id`, `notificaciones` |
| Administrador | `/admin` → `/admin/buques` | `overview`, `buques`, `puertos`, `viajes`, `usuarios`, `constructor-paneles` |
| Gerente | `/gerente` → `/gerente/dashboard` | `dashboard`, `resumen-operativo`, `flota`, `alertas`, `reportes` |

El navegador verifica el rol de Gerencia en todas sus rutas hijas. La configuración compartida conserva una condición específica para Capacitor. Queda fuera del alcance web.

Verificación de Fase 1: compilación de producción, lint y 21 pruebas automatizadas. Angular advierte sobre navegadores antiguos y dependencias CommonJS de exportación.

## Fase 2 · Estructura e integración

- [ ] Consolidar el constructor Admin, el visor Gerente de solo lectura y el componente de gráfica compartido que ya existen en el árbol inicial.
- [ ] Conectar las páginas pendientes con endpoints verificados y centralizar acceso a datos y estados. Revisar contratos y autorización por rol.
- [ ] Documentar el servicio pendiente de paneles asignados. El constructor guarda borradores en el navegador y el visor aún no puede consultar asignaciones.

## Fase 3 · Diseño y experiencia

- [ ] Unificar tokens y modo claro/oscuro en las tres áreas. Añadir carga inicial, transiciones de ruta, esqueletos y estados accesibles con movimiento reducido.

## Fase 4 · Tablero y reportes

- [ ] Completar configuración, persistencia por cuenta, asignación, filtros globales y drill-down. La persistencia y asignación requieren un contrato de API.
- [ ] Incorporar reportes al espacio Admin y revisar vista previa y paginación. Gerencia ya consulta KPIs y exporta CSV, PDF y Excel. Confirmar soporte de rango arbitrario de fechas.

## Fase 5 · QA y pulido

- [ ] Probar cada rol y los casos límite, revisar rendimiento y completar pruebas críticas.
- [ ] Proponer tres funciones diferenciadoras y ejecutar las viables.
