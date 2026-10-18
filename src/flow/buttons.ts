// Small pixel silhouettes shared by the cabinet and its score dialog.
export function arcadeIcon(kind: 'jump' | 'retry' | 'lightning' | 'play' | 'x' | 'star' | 'copy'): string {
  const path = {
    jump: 'M10 3h4v3h3v3h3v3h-6v9h-4v-9H4V9h3V6h3z',
    retry: 'M7 3h10v3h3v3h2v9h-3v3H9v-3h8v-3h2V9h-2V6H7v3h4v3H2V3h3v3h2z',
    lightning: 'M11 2h9l-6 8h5L8 23l3-10H5z',
    play: 'M5 2h4v3h4v3h4v3h4v3h-4v3h-4v3H9v3H5z',
    x: 'M3 3h5v3h3v3h3V6h3V3h4v4h-3v3h-3v4h3v3h3v4h-5v-3h-3v-3h-3v3H7v3H3v-4h3v-3h3v-4H6V7H3z',
    star: 'M10 2h4v5h3v2h6v4h-4v3h-2v6h-4v-3h-2v3H7v-6H5v-3H1V9h6V7h3z',
    copy: 'M7 2h14v18H7V2zm3 3v12h8V5h-8zM3 6h2v16h12v2H3z',
  }[kind];
  return `<svg class="arcade-button-icon" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false"><path d="${path}"/></svg>`;
}
