import { GROUND_Y, RUNNER_SIZE } from '../core/runner';
import { courierBodyScale, displayPackets, isRushSection, type CourierState } from '../core/courier';
import { drawBadger } from './badger';
import { envelopeSize } from '../core/tx-effects';
import { envelopeMark } from './tx-art';
import { NightCity, readNightCityPalette } from './night-city';
import { cityForDeliveries, type CityId } from './cities';

const bitcoin = ['001010000', '001010000', '011111100', '001000110', '001000110', '001111100', '001000110', '001000011', '011111110', '001010000', '001010000'];

/** Original, code-drawn pixel artwork; CSS tokens supply the palette. */
export class RunRenderer {
  private readonly context: CanvasRenderingContext2D;
  private palette: Record<string, string> = {};
  private width = 800;
  private scale = 1;
  private playerAnchor = 128;
  private playerMaxFraction = .28;
  private readonly city:NightCity;
  constructor(private readonly canvas: HTMLCanvasElement) {
    this.context = canvas.getContext('2d')!;
    const styles = getComputedStyle(document.documentElement);
    this.city=new NightCity(readNightCityPalette(styles));
    this.playerAnchor = Number(styles.getPropertyValue('--courier-player-anchor')) || 128;
    this.playerMaxFraction = Number(styles.getPropertyValue('--courier-player-max-fraction')) || .28;
    for (const name of ['color-screen', 'color-line', 'color-line-strong', 'color-muted', 'color-text', 'color-orange', 'color-red-dark', 'art-copper-edge', 'art-copper-shadow', 'art-steel', 'art-steel-dark', 'art-steel-light', 'color-cyan', 'art-cyan-light', 'art-cyan-shadow', 'art-ink']) this.palette[name] = styles.getPropertyValue(`--${name}`).trim();
    this.resize();
  }
  resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(1, rect.width), height = Math.max(1, rect.height);
    this.canvas.width = Math.round(width * pixelRatio);
    this.canvas.height = Math.round(height * pixelRatio);
    this.scale = height / 340;
    this.width = width / this.scale;
    this.context.setTransform(pixelRatio * this.scale, 0, 0, pixelRatio * this.scale, 0, 0);
    this.context.imageSmoothingEnabled = false;
  }
  draw(state: CourierState, active: boolean, reducedMotion: boolean,scene?:{city:CityId;landmarkDistance:number}): void {
    const ctx = this.context, p = this.palette;
    const rect = (x: number, y: number, w: number, h: number, color: string) => { ctx.fillStyle = color; ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
    const poly = (points: number[][], color: string) => {
      ctx.fillStyle = color; ctx.beginPath(); points.forEach(([x, y], i) => i ? ctx.lineTo(Math.round(x), Math.round(y)) : ctx.moveTo(Math.round(x), Math.round(y))); ctx.closePath(); ctx.fill();
    };
    this.city.draw(ctx,this.width,state.x-80,isRushSection(state.landedIndex),reducedMotion,.76,scene?.city ?? cityForDeliveries(state.confirmations).id,scene?.landmarkDistance ?? state.x-80);
    if (isRushSection(state.landedIndex)) {
      rect(0, 0, this.width, 3, p['color-red-dark']);
      // Sparse paper trails convey traffic; collision geometry stays unobscured.
      if (!reducedMotion && active) for (let n = 0; n < 4; n++) {
        const x = this.width - (state.elapsedMs * .10 + n * 137) % (this.width + 30);
        rect(x, 28 + n * 16, 14, 2, p['art-steel-light']);
      }
    }
    // The fall area stays separate from the distant skyline.
    rect(0, GROUND_Y + 86, this.width, 1, p['color-line']);
    for (let x = 12; x < this.width; x += 32) rect(x, GROUND_Y + 96, 2, 2, p['color-line']);
    const camera = state.x - Math.min(this.playerAnchor, this.width * this.playerMaxFraction);
    const current = state.platforms.find(platform => platform.index === state.landedIndex);
    for (const platform of state.platforms) {
      const x = platform.x - camera, y = platform.top + 8, depth = 12, h = platform.confirmed ? 65 : 28;
      if (x > this.width + 20 || x + platform.width < -20) continue;
      const isBlock = platform.confirmed;
      const face = p[isBlock ? 'color-orange' : 'art-steel'];
      const top = p[isBlock ? 'art-copper-edge' : 'art-steel-light'];
      const side = p[isBlock ? 'art-copper-shadow' : 'art-steel-dark'];
      rect(x + 5, y + h + 8, platform.width, 4, p['art-ink']);
      poly([[x, y], [x + depth, y - depth], [x + platform.width + depth, y - depth], [x + platform.width, y]], top);
      poly([[x + platform.width, y], [x + platform.width + depth, y - depth], [x + platform.width + depth, y + h - depth], [x + platform.width, y + h]], side);
      rect(x, y, platform.width, h, face);
      rect(x, y, platform.width, 2, top);
      rect(x, y + h - 3, platform.width, 3, side);
      if (isBlock) {
        const glyphX = x + Math.floor((platform.width - bitcoin[0].length * 3) / 2);
        const glyphY = y + Math.floor((h - bitcoin.length * 3) / 2);
        bitcoin.forEach((row, iy) => [...row].forEach((value, ix) => { if (value === '1') rect(glyphX + ix * 3, glyphY + iy * 3, 3, 3, p['color-text']); }));
        if (platform.index > state.landedIndex) for (let y = 84; y < GROUND_Y - 12; y += 10) rect(x - 9, y, 1, 3, p['color-orange']);
      } else {
        // Waiting trays are shallow. They are not already-confirmed blocks.
        rect(x + 12, y + 10, platform.width - 24, 6, side);
      }
    }
    for (const packet of displayPackets(state)) {
      const x = packet.x - camera, y = packet.y;
      const size = envelopeSize(packet.effect), halfW = size.width / 2, halfH = size.height / 2;
      const stackOffset = (packet.transactions.length - 1) * 5;
      if (x + halfW + stackOffset <= 0 || x - halfW >= this.width) continue;
      const face = p['color-cyan'], flap = p['art-cyan-light'];
      for (let n = packet.transactions.length - 1; n > 0; n--) { rect(x - halfW + n*5, y - halfH - n*5, halfW*2, halfH*2, p['art-ink']); rect(x - halfW + 2 + n*5, y - halfH + 2 - n*5, halfW*2-4, halfH*2-4, face); }
      rect(x - halfW, y - halfH, halfW*2, halfH*2, p['art-ink']);
      rect(x - halfW+3, y - halfH+3, halfW*2-6, halfH*2-6, face);
      poly([[x-halfW+3,y-halfH+3],[x,y],[x+halfW-3,y-halfH+3]],flap);
      for (const mark of envelopeMark(packet.effect)) rect(x + mark.x, y + mark.y, mark.width, mark.height, p['art-ink']);
    }
    const x = state.x - camera - RUNNER_SIZE / 2;
    // Shadow is confined to a real supporting block, so gaps remain legible.
    if (state.grounded && current) rect(x - 4, GROUND_Y + 2, RUNNER_SIZE + 8, 3, p['art-ink']);
    const airborne = !state.grounded && state.status === 'playing';
    const pose = airborne ? 3 : active && !reducedMotion ? 1 + Math.floor(state.elapsedMs / 110) % 2 : 0;
    const deliveryAge = state.elapsedMs - state.lastDeliveryAt;
    drawBadger(ctx, x + RUNNER_SIZE / 2, state.y + RUNNER_SIZE, pose, 56 * courierBodyScale(state), !reducedMotion && deliveryAge >= 0 && deliveryAge < 96 ? 3 : 0);
    if (state.pending.length) {
      rect(x - 25, state.y - 11, 14, 11, p['art-ink']); rect(x - 23, state.y - 9, 10, 7, p['color-cyan']);
    }
  }
}
