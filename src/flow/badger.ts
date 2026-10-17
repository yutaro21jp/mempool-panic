const sheet = new Image();
sheet.src = '/art/badger-courier-v1.png';
interface Frame { x: number; y: number; width: number; height: number }
let frames: Frame[] = [], maximumHeight = 1;

sheet.addEventListener('load', () => {
  const canvas = document.createElement('canvas');
  canvas.width = sheet.naturalWidth; canvas.height = sheet.naturalHeight;
  const context = canvas.getContext('2d'); if (!context) return;
  context.drawImage(sheet, 0, 0);
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
  const cellWidth = canvas.width / 2, cellHeight = canvas.height / 2;
  frames = Array.from({ length: 4 }, (_, index) => {
    const cellX = index % 2 * cellWidth, cellY = Math.floor(index / 2) * cellHeight;
    let left = cellWidth, right = 0, top = cellHeight, bottom = 0;
    for (let y = 0; y < cellHeight; y++) for (let x = 0; x < cellWidth; x++) {
      if (pixels[((cellY + y) * canvas.width + cellX + x) * 4 + 3] < 40) continue;
      left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y);
    }
    return { x: cellX + left, y: cellY + top, width: right - left + 1, height: bottom - top + 1 };
  });
  maximumHeight = Math.max(...frames.map(frame => frame.height));
});

/** Alpha bounds align the generated poses at the feet without rewriting the PNG. */
export function drawBadger(ctx: CanvasRenderingContext2D, x: number, feet: number, pose: number, height = 56, squash = 0): void {
  const frame = frames[pose] ?? frames[0];
  if (!frame) return;
  const ratio = height / maximumHeight;
  const width = frame.width * ratio + squash * 2, renderedHeight = frame.height * ratio - squash;
  ctx.drawImage(sheet, frame.x, frame.y, frame.width, frame.height, Math.round(x - width / 2), Math.round(feet - renderedHeight), Math.round(width), Math.round(renderedHeight));
}
