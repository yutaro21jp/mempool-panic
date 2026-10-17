import { EFFECT_KINDS, effectFor } from '../core/tx-effects';
import { runCopy, type RunLanguage } from './copy';
import { envelopeSvg } from './tx-art';

/** Still examples for before/after a run; never layered over moving terrain. */
export function howToPlay(language: RunLanguage): string {
  const t = runCopy(language);
  return `<section class="run-instructions" aria-labelledby="how-to-play-title"><h2 id="how-to-play-title">${t.howToPlay}</h2><p class="instruction-controls">${t.controls}</p><div class="badger-note how-to-badger"><span class="badger-portrait" aria-hidden="true"></span><div><strong>${t.badgerSays}</strong><p>${t.howToPlayCopy}</p></div></div><p class="instruction-note">${t.scoringGuide}</p><h3>${t.pickupTitle}</h3><div class="tx-effect-guide" role="list" aria-label="${t.pickupTitle}">${EFFECT_KINDS.map(kind=>`<span role="listitem" data-effect="${kind}">${envelopeSvg(effectFor(kind))}<strong>${t[kind]}</strong></span>`).join('')}</div><p class="instruction-note">${t.effectGuide}</p></section>`;
}
