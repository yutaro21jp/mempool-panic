import Phaser from 'phaser';

export interface VisualBlock { sizeVb: number; rate: number }
type Point = readonly [number, number];
type Tile = VisualBlock & { index: number };

/** All contours, including diagonals, share one integer pixel grid. */
class PixelInk {
  constructor(private readonly graphics: Phaser.GameObjects.Graphics) {}
  rect(x: number, y: number, width: number, height: number, color: number): void {
    this.graphics.fillStyle(color);
    this.graphics.fillRect(Math.round(x), Math.round(y), Math.round(width), Math.round(height));
  }
  polygon(points: readonly Point[], color: number): void {
    const bottom = Math.max(...points.map(point => point[1]));
    for (let y = Math.min(...points.map(point => point[1])); y < bottom; y++) {
      const crossings: number[] = [];
      for (let i = 0; i < points.length; i++) {
        const [ax, ay] = points[i], [bx, by] = points[(i + 1) % points.length];
        if ((ay <= y && by > y) || (by <= y && ay > y)) crossings.push(ax + (y + 0.5 - ay) * (bx - ax) / (by - ay));
      }
      crossings.sort((a, b) => a - b);
      for (let i = 0; i < crossings.length; i += 2) {
        const left = Math.ceil(crossings[i] - 0.5);
        this.rect(left, y, Math.ceil(crossings[i + 1] - 0.5) - left, 1, color);
      }
    }
  }
}

/** Quiet title blocks; area-proportional transaction packing during play. */
export function createBlockVisual(parent: HTMLElement, demo = false): { update: (blocks: VisualBlock[]) => void; destroy: () => void } {
  let selected: VisualBlock[] = [], dirty = true;
  const styles = getComputedStyle(document.documentElement);
  const color = (name: string) => Number.parseInt(styles.getPropertyValue(name).trim().replace('#', ''), 16);
  const p = {
    ink: color('--art-ink'), screen: color('--color-screen'), text: color('--color-text'),
    orange: color('--color-orange'), orangeDark: color('--art-copper-shadow'), orangeLight: color('--art-copper-edge'),
    steel: color('--art-steel'), steelLight: color('--art-steel-light'), steelDark: color('--art-steel-dark'),
    cyan: color('--color-cyan'), cyanLight: color('--art-cyan-light'), cyanDark: color('--art-cyan-shadow'),
    green: color('--color-green'), greenDark: color('--art-green-shadow'),
  };

  class BlockScene extends Phaser.Scene {
    private graphics!: Phaser.GameObjects.Graphics;
    create(): void { this.graphics = this.add.graphics(); this.draw(); }
    update(): void {
      if (!dirty) return;
      dirty = false; this.draw();
    }
    draw(): void {
      if (!this.graphics) return;
      this.graphics.clear();
      const ink = new PixelInk(this.graphics);
      const rect = ink.rect.bind(ink), polygon = ink.polygon.bind(ink);
      const transaction = (x: number, y: number, width: number, height: number, rate: number) => {
        const base = rate >= 40 ? p.green : rate >= 20 ? p.cyan : p.orange;
        const shadow = rate >= 40 ? p.greenDark : rate >= 20 ? p.cyanDark : p.orangeDark;
        rect(x, y, width, height, base);
        rect(x, y, width, 1, rate >= 40 ? p.cyanLight : p.orangeLight);
        rect(x + width - 1, y + 1, 1, height - 1, shadow);
        rect(x, y + height - 2, width, 2, shadow);
      };
      const blockShell = (x: number, y: number, width: number, height: number, depth: number, active: boolean) => {
        polygon([[x - 2, y], [x + depth - 1, y - depth - 2], [x + width + depth + 2, y - depth - 2], [x + width + depth + 2, y + height - depth], [x + width + 1, y + height + 2], [x - 2, y + height + 2]], p.ink);
        polygon([[x, y], [x + depth, y - depth], [x + width + depth, y - depth], [x + width, y]], p.steel);
        polygon([[x + width, y], [x + width + depth, y - depth], [x + width + depth, y + height - depth], [x + width, y + height]], p.steelDark);
        // A single bright upper contour and a dark side make the block legible.
        polygon([[x, y], [x + depth, y - depth], [x + width + depth, y - depth], [x + width + depth - 1, y - depth + 1], [x + depth, y - depth + 1], [x + 1, y]], p.steelLight);
        rect(x, y, width, height, p.steel);
        rect(x + 2, y + 2, width - 4, height - 4, p.screen);
        rect(x, y, width, 1, active ? p.cyanLight : p.steelLight);
        rect(x, y, 1, height, active ? p.cyan : p.steelLight);
      };
      if (demo) {
        // Three quiet block silhouettes, like the explorer's horizontal chain.
        // No pool mosaic or explanatory chrome in the title illustration.
        const bitcoin = ['001010000', '001010000', '011111100', '001000110', '001000110', '001111100', '001000110', '001000011', '011111110', '001010000', '001010000'];
        for (let i = 0; i < 3; i++) {
          const bx = 7 + i * 79, by = 48;
          const w = 55, h = 55, d = 14;
          // Match the explorer: pending on the left, confirmed on the right.
          const isConfirmed = i === 2;
          const front = isConfirmed ? p.orange : p.steel;
          const top = isConfirmed ? p.orangeLight : p.steelLight;
          const side = isConfirmed ? p.orangeDark : p.steelDark;
          polygon([[bx + 3, by + h + 3], [bx + w + 3, by + h + 3], [bx + w + d + 5, by + h - d + 1], [bx + w + d + 7, by + h - d + 5], [bx + w + 5, by + h + 7], [bx + 3, by + h + 7]], p.ink);
          polygon([[bx - 2, by - 1], [bx + d - 1, by - d - 2], [bx + w + d + 2, by - d - 2], [bx + w + d + 2, by + h - d], [bx + w + 1, by + h + 2], [bx - 2, by + h + 2]], p.ink);
          polygon([[bx, by], [bx + d, by - d], [bx + w + d, by - d], [bx + w, by]], top);
          polygon([[bx + w, by], [bx + w + d, by - d], [bx + w + d, by + h - d], [bx + w, by + h]], side);
          rect(bx, by, w, h, front);
          rect(bx, by, w, 1, top); rect(bx, by, 1, h, top);
          rect(bx, by + h - 2, w, 2, side);
          if (isConfirmed) {
            const scale = 2;
            const glyphX = bx + Math.floor((w - bitcoin[0].length * scale) / 2);
            const glyphY = by + Math.floor((h - bitcoin.length * scale) / 2);
            bitcoin.forEach((row, y) => [...row].forEach((value, x) => {
              if (value === '1') rect(glyphX + x * scale, glyphY + y * scale, scale, scale, p.text);
            }));
          }
        }
        return;
      }
      // Each leaf is one transaction. Area follows vB, including empty space.
      const pack = (tiles: Tile[], x: number, y: number, width: number, height: number): void => {
        if (!tiles.length || width < 1 || height < 1) return;
        if (tiles.length === 1) {
          const tile = tiles[0];
          if (tile.index >= 0) transaction(x, y, width - 1, height - 1, tile.rate);
          else {
            rect(x, y, width - 1, height - 1, p.steelDark);
            for (let px = x + 3; px < x + width - 3; px += 6) for (let py = y + 3; py < y + height - 3; py += 6) rect(px, py, 1, 1, p.steel);
          }
          return;
        }
        const total = tiles.reduce((sum, tile) => sum + tile.sizeVb, 0);
        let sum = 0, split = 1, closest = Infinity;
        for (let i = 1; i < tiles.length; i++) {
          sum += tiles[i - 1].sizeVb;
          if (Math.abs(total / 2 - sum) < closest) { closest = Math.abs(total / 2 - sum); split = i; }
        }
        const left = tiles.slice(0, split), right = tiles.slice(split);
        const ratio = left.reduce((sum, tile) => sum + tile.sizeVb, 0) / total;
        if (width >= height) {
          const cut = Math.round(width * ratio);
          pack(left, x, y, cut, height); pack(right, x + cut, y, width - cut, height);
        } else {
          const cut = Math.round(height * ratio);
          pack(left, x, y, width, cut); pack(right, x, y + cut, width, height - cut);
        }
      };
      const data = selected;
      const tiles: Tile[] = data.map((tx, index) => ({...tx, index}));
      const used = data.reduce((sum, tx) => sum + tx.sizeVb, 0);
      if (used < 1000) tiles.push({sizeVb:1000 - used,rate:0,index:-1});

      polygon([[42, 148], [175, 148], [217, 106], [229, 112], [185, 156], [46, 156]], p.ink);
      blockShell(45, 48, 132, 95, 32, true);
      pack(tiles, 50, 53, 123, 86);
    }
  }
  const game = new Phaser.Game({
    type: Phaser.CANVAS, parent, width: 240, height: demo ? 140 : 170, transparent: true,
    pixelArt: true, antialias: false, roundPixels: true, banner: false,
    audio: { noAudio: true }, fps: { target: 20, forceSetTimeOut: true },
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH }, scene: BlockScene,
  });
  game.canvas.setAttribute('aria-hidden', 'true');
  return { update: blocks => { selected = blocks; dirty = true; }, destroy: () => game.destroy(true) };
}
