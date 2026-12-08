# Especificación de la web NaviPort

## Propósito y alcance

Definir la aplicación web de NaviPort bajo `frontend_navi/src/app/web/`: navegación por rol, paneles conectados a la API, estilo coherente y cambios aislados del flujo móvil. Esta especificación cubre **Cliente, Administrador y Gerente**; Operador pertenece al flujo híbrido y queda fuera de este alcance.

## Roles y flujos

- **Administrador:** inicia sesión, gestiona la operación y usuarios, construye tableros con visualizaciones, configura reportes y publica tableros para gerentes. Es el único rol web que crea, modifica, duplica o elimina tableros.
- **Gerente:** inicia sesión y consulta únicamente los tableros publicados para él o para todos. Puede filtrar por fecha, ruta y estado; no puede crear, editar, mover, redimensionar, eliminar ni publicar.
- **Cliente:** flujo independiente de seguimiento: resumen, envíos, detalle y notificaciones. Comparte identidad visual y componentes genéricos, no el constructor ni los datos internos de administración.

## Navegación observada y objetivo

Rutas verificadas contra `frontend_navi/src/app/app.routes.ts` y `app/web`:

- **Cliente:** `/portal-cliente` (resumen), `/portal-cliente/envios`, `/portal-cliente/envios/:id`, `/portal-cliente/notificaciones`, `/portal-cliente/cotizaciones` y `/portal-cliente/perfil`; protegido para Cliente y rol verificado con la API.
- **Administrador:** `/admin` redirige a `/admin/inicio` (estado operativo y accesos). Tableros: `/admin/tableros` (lista), `/admin/tableros/:id` (lectura) y `/admin/tableros/:id/editar` (editor). Además `viajes`, `buques`, `puertos`, `usuarios`, `cotizaciones`, `auditoria`, `reportes` y `perfil`. Rutas definidas en `web/admin/admin.routes.ts`.
- **Gerente:** `/gerente` redirige a `/gerente/dashboard` (visor de tableros asignados); también existen `/gerente/resumen-operativo`, `/gerente/flota`, `/gerente/alertas`, `/gerente/reportes` y `/gerente/perfil`.
- **Acceso y público:** `/servicios` abre el acceso; `/login` redirige a `/servicios?acceso=login`. Existen `/rutas-maritimas`, `/seguimiento-maritimo`, `/preparar-embarque`, `/operacion-de-flota`, `/contenedores` y `/privacidad`. Los destinos revisados están registrados.

## Estructura

La estructura real y el flujo de datos están en [ARQUITECTURA-WEB.md](ARQUITECTURA-WEB.md). Reutilizar `app/web/shared` cuando un patrón sea común a más de una pantalla; no crear componentes genéricos sin dos usos reales. Evitar acoplar la web a componentes Ionic globales que alteren pantallas móviles.

**Términos de interfaz:** *tablero* (el contenedor) y *visualización* (cada gráfico, KPI, tabla, mapa o imagen). No usar «widget» ni «panel» en textos visibles.

## Reglas de implementación

- Sin `console.log`, código muerto, textos o números mágicos. Centralizar textos/configuración repetidos y nombrar constantes de dominio.
- Tipado estricto: DTOs y respuestas explícitos; validar datos externos y mantener cálculos fuera de las plantillas.
- Componentes pequeños, de responsabilidad única. Un servicio/adaptador web centraliza API, sesión y errores; no duplicar `fetch` en páginas.
- No usar datos de demostración en una pantalla conectada a producción. Si una maqueta necesita datos ficticios, etiquetarlos como demostración.
- La edición y publicación de tableros son exclusivas del Administrador. El Gerente recibe una proyección asignada de solo lectura; no confiar solo en ocultar controles, el backend debe autorizar.
- La persistencia debe quedar asociada a la cuenta/identidad y sobrevivir a otra sesión o dispositivo; no tratar `localStorage` por correo como persistencia de servidor ni como autorización.

## Diseño y accesibilidad

- Usar los tokens del sistema de diseño y variables CSS de la web; no repetir hexadecimales por pantalla.
- Claro y oscuro en todas las vistas y gráficas, con contraste suficiente y sin depender solo del color.
- Diseño adaptable a escritorio, ventanas estrechas y zoom; controles con foco visible, teclado y etiquetas accesibles.
- Transiciones breves y coherentes; respetar `prefers-reduced-motion`.
- Una sola implementación reutilizable de gráficas; prohibido dibujar gráficas a mano cuando la librería elegida resuelve el caso.

## Criterios de aceptación

1. Los tres roles llegan a sus rutas autorizadas; el Cliente no accede a paneles internos.
2. Solo el Administrador puede construir y publicar tableros; un Gerente solo puede consultar los publicados para él y filtrarlos.
3. Las publicaciones, visualizaciones y disposición persisten por cuenta en el backend; cambiar de cuenta no mezcla datos.
4. Vistas web usan API tipada con estados de carga, vacío, error y reintento; no muestran datos de demostración como reales.
5. Se usa el componente de gráfica único, el sistema de variables, y se verifica claro/oscuro, teclado, foco, móvil/ventana estrecha y movimiento reducido.
6. La entrega pasa lint, build y pruebas dirigidas; se revisan enlaces sin destino y navegación por rol.
