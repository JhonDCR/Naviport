const naviportChartPalette = [
  '#118DFF', '#12239E', '#E66C37', '#6B007B',
  '#E044A7', '#744EC2', '#D9B300', '#D64550',
] as const;

/**
 * La misma secuencia de tonos para el modo oscuro, con menos saturación y con brillo medio: sobre negro los
 * originales o se pierden (#12239E, #6B007B) o encandilan (#118DFF, #D9B300). Todos ≥ 5,7:1 sobre #111.
 */
const naviportChartPaletteDark = [
  '#5B8FD9', '#8A93D6', '#D08A5C', '#B07CC0',
  '#CF7FAE', '#9A8AD6', '#C8AC52', '#D07A80',
] as const;

/** Shared Power BI-inspired chart theme; surfaces inherit the active web theme. */
export function naviportChartTheme(dark: boolean) {
  return {
    palette: Array.from<string>(dark ? naviportChartPaletteDark : naviportChartPalette),
    gridColor: dark ? '#2f3336' : '#E1DFDD',
    // Texto dentro de barras o embudos: blanco sobre los tonos fuertes del claro, negro sobre los apagados del oscuro.
    insideLabel: dark ? '#000000' : '#FFFFFF',
    animationDuration: 180,
    // Al filtrar, las barras y porciones viajan de un valor al otro: algo más lento, para poder seguirlo.
    animationDurationUpdate: 320,
    animationEasingUpdate: 'cubicOut' as const,
    textStyle: { fontFamily: '"Segoe UI", system-ui, sans-serif', fontSize: 13 },
  };
}
