import { effectKind, envelopeSize, type TxEffect } from '../core/tx-effects';

// The moving pickups and the still legend use the very same pixel marks.
const marks = {
  fast: ['1001000', '0100100', '0010010', '0001001', '0010010', '0100100', '1001000'],
  slow: ['0001001', '0010010', '0100100', '1001000', '0100100', '0010010', '0001001'],
  large: ['00100', '00100', '11111', '00100', '00100'],
  small: ['00000', '00000', '11111', '00000', '00000'],
};
export function envelopeMark(effect: TxEffect): { x: number; y: number; width: number; height: number }[] {
  const rows = marks[effectKind(effect)], cell = 3;
  return rows.flatMap((row, y) => [...row].flatMap((pixel, x) => pixel === '1' ? [{ x: (x - row.length / 2) * cell, y: (y - rows.length / 2) * cell + 1, width: cell, height: cell }] : []));
}
export function envelopeSvg(effect: TxEffect): string {
  const { width, height } = envelopeSize(effect), x = -width / 2, y = -height / 2;
  return `<svg viewBox="-28 -21 56 42" class="tx-effect-icon" aria-hidden="true" focusable="false"><rect class="tx-outline" x="${x}" y="${y}" width="${width}" height="${height}"/><rect class="tx-face" x="${x+3}" y="${y+3}" width="${width-6}" height="${height-6}"/><path class="tx-flap" d="M${x+3} ${y+3}L0 0L${-x-3} ${y+3}Z"/>${envelopeMark(effect).map(r=>`<rect class="tx-mark" x="${r.x}" y="${r.y}" width="${r.width}" height="${r.height}"/>`).join('')}</svg>`;
}
