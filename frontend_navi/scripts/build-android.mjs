// Compila la web con la URL de la API para la app y la copia al proyecto Android (no genera el APK).
//
//   npm run build:android -- --api=https://api.ejemplo.ec/api/v1    versión publicable (exige https)
//   npm run android:dev                                             emulador: API de la PC en 10.0.2.2:3000
//   npm run android:dev -- --api=http://192.168.1.20:3000/api/v1    teléfono en la misma red wifi
//   npm run android:demo -- --api=https://api.ejemplo.ec/api/v1     como la publicable, con el acceso de prueba
//
// También acepta la URL en la variable NAVIPORT_API_URL.
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { networkInterfaces } from 'node:os';

const require = createRequire(import.meta.url);
const args = process.argv.slice(2);
const dev = args.includes('--dev');
// Demo: build de producción que conserva los botones «Entrar como Cliente / Operador» (y la contraseña de
// prueba que usan). Solo para presentar la app; nunca para la tienda.
const demo = !dev && args.includes('--demo');

function option(name) {
  const inline = args.find((arg) => arg.startsWith(`--${name}=`));
  if (inline) return inline.slice(name.length + 3);
  const index = args.indexOf(`--${name}`);
  return index >= 0 ? args[index + 1] : undefined;
}

function fail(message) {
  console.error(`\n${message}\n`);
  process.exit(1);
}

function lanAddresses() {
  return Object.values(networkInterfaces())
    .flat()
    .filter((net) => net && net.family === 'IPv4' && !net.internal)
    .map((net) => net.address);
}

const rawApi = option('api') ?? process.env.NAVIPORT_API_URL;
let api = null;
if (rawApi) {
  try {
    api = new URL(rawApi);
  } catch {
    fail(`«${rawApi}» no es una URL válida. Ejemplo: --api=https://api.ejemplo.ec/api/v1`);
  }
  if (!['http:', 'https:'].includes(api.protocol)) fail('La URL de la API debe empezar por http:// o https://.');
  if (!dev && api.protocol !== 'https:') {
    fail('La versión publicable exige una API https. Para probar contra la API local usa «npm run android:dev».');
  }
  if (!api.pathname.replace(/\/+$/, '').endsWith('/api/v1')) {
    console.warn(`Aviso: la URL no termina en /api/v1 (${api.href}); revisa que sea la base de la API.`);
  }
} else if (!dev) {
  fail(`Falta la URL de la API: npm run ${demo ? 'android:demo' : 'build:android'} -- --api=https://api.ejemplo.ec/api/v1`);
}

const apiUrl = api ? api.href.replace(/\/+$/, '') : null;

function run(script, scriptArgs, env = {}) {
  // Node directo, sin shell: los argumentos (la URL entre comillas) llegan tal cual también en Windows.
  const result = spawnSync(process.execPath, [script, ...scriptArgs], {
    stdio: 'inherit',
    env: { ...process.env, ...env },
  });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

const buildArgs = ['build'];
if (dev) buildArgs.push('--configuration', 'development');
else if (demo) buildArgs.push('--configuration', 'production,demo');
if (apiUrl) buildArgs.push('--define', `NAVIPORT_NATIVE_API_URL=${JSON.stringify(apiUrl)}`);

console.log(`\nAPI de la app: ${apiUrl ?? 'http://10.0.2.2:3000/api/v1 (emulador)'}\n`);
if (demo) console.log('Build de demo: incluye el acceso de prueba (Cliente y Operador). No lo publiques en la tienda.\n');
run(require.resolve('@angular/cli/bin/ng.js'), buildArgs);
run(require.resolve('@capacitor/cli/bin/capacitor'), ['sync', 'android'], dev ? { NAVIPORT_ANDROID_DEV: '1' } : {});

if (dev) {
  const ips = lanAddresses();
  console.log('\nListo. Abre Android Studio con «npm run android:open» y ejecuta la app.');
  if (!apiUrl && ips.length) {
    console.log(`Para un teléfono en la misma wifi: npm run android:dev -- --api=http://${ips[0]}:3000/api/v1`);
  }
} else {
  console.log('\nListo. El proyecto Android quedó sincronizado; genera el APK o el AAB firmado desde Android Studio.');
}
