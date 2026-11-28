/** Shared palette for operational charts; surfaces inherit the active web theme. */
export function naviportChartTheme(dark: boolean, accent: string) {
  return {
    palette: [accent, '#ffb703', dark ? '#91b8df' : '#5186c2', '#778395', '#87b5ac', '#a296bc'],
    animationDuration: 420,
    animationDurationUpdate: 220,
    textStyle: { fontFamily: 'Poppins, sans-serif', fontSize: 11 },
  };
}
