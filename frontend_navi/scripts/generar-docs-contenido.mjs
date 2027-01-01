// Genera docs/POLITICAS.md y docs/MANUAL-USUARIO.md a partir del contenido que muestra la app
// (src/app/core/contenido/*.ts), para que el documento del equipo y la pantalla digan lo mismo.
// Uso, dentro de frontend_navi:  npm run docs:contenido   (Node 22.6+ ejecuta TypeScript sin compilar).
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const raiz = new URL('../../', import.meta.url);
const { POLITICAS, ORDEN_POLITICAS, fechaVigencia } = await import('../src/app/core/contenido/politicas.ts');
const { AYUDA, MANUAL } = await import('../src/app/core/contenido/ayuda.ts');

const aviso = (origen) =>
  `<!-- Generado por frontend_navi/scripts/generar-docs-contenido.mjs desde ${origen}. No editar a mano: cambia el .ts y vuelve a generar. -->`;

const ancla = (texto) =>
  texto.toLowerCase().replace(/[^\p{L}\p{N} -]/gu, '').trim().replace(/ /g, '-');

function seccion(s, nivel = '###') {
  const partes = [`${nivel} ${s.titulo}`, ''];
  for (const p of s.parrafos ?? []) partes.push(p, '');
  for (const p of s.puntos ?? []) partes.push(`- ${p}`);
  if (s.puntos?.length) partes.push('');
  if (s.ejemplo) partes.push(`> Por ejemplo: ${s.ejemplo}`, '');
  if (s.enlace) partes.push(`[${s.enlace.texto}](${s.enlace.url})`, '');
  return partes.join('\n');
}

// ---------- Políticas ----------
{
  const lineas = [
    aviso('src/app/core/contenido/politicas.ts'),
    '',
    '# Políticas de NaviPort',
    '',
    'Textos vigentes que ve el usuario. En la app móvil: **Perfil › Ayuda y legal** y el pie del inicio de sesión. En la web: `/privacidad`, `/terminos` y `/seguridad` (enlazadas en el pie de página).',
    '',
    ...ORDEN_POLITICAS.map((id) => `- [${POLITICAS[id].titulo}](#${ancla(POLITICAS[id].titulo)})`),
    '',
  ];
  for (const id of ORDEN_POLITICAS) {
    const p = POLITICAS[id];
    lineas.push(`## ${p.titulo}`, '', `*Vigente desde el ${fechaVigencia(p.vigente)}.* ${p.entrada}`, '', '**En resumen**', '');
    for (const r of p.resumen) lineas.push(`- **${r.titulo}** ${r.texto}`);
    lineas.push('');
    if (p.tabla) {
      const fila = (celdas) => `| ${celdas.join(' | ')} |`;
      lineas.push(`### ${p.tabla.titulo}`, '', fila(p.tabla.columnas), fila(p.tabla.columnas.map(() => '---')), ...p.tabla.filas.map(fila), '');
    }
    for (const s of p.secciones) lineas.push(seccion(s));
  }
  lineas.push(
    '## Para el equipo',
    '',
    '- Cada afirmación de estos textos corresponde a algo que el sistema hace hoy (caducidad del JWT, límites de intentos, revocación al cambiar la contraseña, OCR en el dispositivo, sin GPS). Si cambias ese comportamiento, cambia el texto en `politicas.ts` y vuelve a generar este archivo.',
    '- Al cambiar una política, actualiza `VERSION_POLITICAS` en `politicas.ts`: la fecha se muestra al usuario.',
    '',
  );
  writeFileSync(new URL('docs/POLITICAS.md', raiz), lineas.join('\n'));
}

// ---------- Manual de usuario ----------
{
  const pantallas = {
    cliente: ['inicio-cliente', 'seguimiento', 'detalle-envio', 'cotizaciones'],
    operador: ['inicio-operador', 'escaner'],
    gestion: ['geovisor', 'reportes'],
  };
  const donde = {
    cliente: 'App móvil (rol Cliente). También existe el portal web de cliente.',
    operador: 'App móvil (rol Operador).',
    gestion: 'Panel web (roles Gerente y Administrador).',
  };
  const orden = ['cliente', 'operador', 'gestion'];
  const lineas = [
    aviso('src/app/core/contenido/ayuda.ts'),
    '',
    '# Manual de usuario de NaviPort',
    '',
    'Guía por rol. En la app, el mismo contenido está en **Perfil › Ayuda y legal › Manual de uso**, y cada pantalla principal tiene un botón **«?»** con su explicación corta. En la web, el «?» del Geovisor y de Reportes abre la ayuda y, desde ella, el manual.',
    '',
    ...orden.map((publico) => `- [${MANUAL[publico].titulo.replace('Manual de uso · ', '')}](#${ancla(MANUAL[publico].titulo)})`),
    `- [Políticas y seguridad](#${ancla('Políticas y seguridad')})`,
    '',
  ];
  for (const publico of orden) {
    const m = MANUAL[publico];
    lineas.push(`## ${m.titulo}`, '', `${m.entrada} *${donde[publico]}*`, '');
    for (const s of m.secciones) lineas.push(seccion(s));
    lineas.push('### Pantallas', '');
    for (const clave of pantallas[publico]) {
      const t = AYUDA[clave];
      lineas.push(`#### ${t.titulo}`, '', t.resumen, '');
      t.pasos.forEach((paso, i) => lineas.push(`${i + 1}. ${paso}`));
      lineas.push('');
    }
  }
  lineas.push(
    '## Políticas y seguridad',
    '',
    'Privacidad, términos de uso y seguridad de las sesiones: ver [POLITICAS.md](POLITICAS.md). Permisos del dispositivo (cámara y avisos): ver [MOVIL-PERMISOS.md](MOVIL-PERMISOS.md).',
    '',
  );
  writeFileSync(new URL('docs/MANUAL-USUARIO.md', raiz), lineas.join('\n'));
}

console.log('Generados:', fileURLToPath(new URL('docs/POLITICAS.md', raiz)), 'y MANUAL-USUARIO.md');
