import { boatOutline } from 'ionicons/icons';

/** Barco blanco sobre azul, igual que en la web. El visor de PDF no conoce las clases de Ionicons: el trazo va en atributos. */
const ship = boatOutline.slice(boatOutline.indexOf('>') + 1, boatOutline.lastIndexOf('</svg>'))
  .replace(/ class='ionicon-fill-none[^']*'/g, ' fill="none" stroke="#ffffff" stroke-width="34"');
const logo = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="120" fill="#005cff"/>'
  + `<g transform="translate(97 97) scale(.62)" fill="#ffffff">${ship}</g></svg>`;

/**
 * Identidad de la empresa en los documentos que se descargan (PDF de manifiestos y reportes).
 * Para usar el logo definitivo basta con poner su SVG en `logo`: lo toman todas las plantillas.
 */
export const brand = {
  name: 'NaviPort',
  tagline: 'Logística marítima',
  logo,
  colors: { primary: '#005cff', navy: '#152238', ink: '#1f2937', muted: '#64748b', border: '#dce3eb', surface: '#f4f7fb' },
} as const;
