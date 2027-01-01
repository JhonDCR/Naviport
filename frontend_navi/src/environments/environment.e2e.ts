// Build de pruebas de navegador (`ng serve --configuration e2e`, lo usa Playwright).
// Rutas relativas: el dev-server las reenvía a la API de prueba (e2e/proxy.e2e.json → puerto 3100),
// así no hace falta CORS ni toca la API de desarrollo del puerto 3000.
export const environment = {
  production: false,
  apiUrl: '/api/v1',
  nativeApiUrl: '',
  webApiBaseUrl: '/api/v1',
};
