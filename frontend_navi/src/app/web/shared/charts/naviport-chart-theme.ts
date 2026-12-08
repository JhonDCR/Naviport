export const naviportChartPalette = [
  '#118DFF', '#12239E', '#E66C37', '#6B007B',
  '#E044A7', '#744EC2', '#D9B300', '#D64550',
] as const;

/** Shared Power BI-inspired chart theme; surfaces inherit the active web theme. */
export function naviportChartTheme(dark: boolean) {
  return {
    palette: Array.from<string>(naviportChartPalette),
    gridColor: dark ? '#484644' : '#E1DFDD',
    animationDuration: 250,
    animationDurationUpdate: 180,
    textStyle: { fontFamily: '"Segoe UI", system-ui, sans-serif', fontSize: 13 },
  };
}
