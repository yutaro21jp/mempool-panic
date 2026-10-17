import { BLOCK_CAPACITY, POOL_SLOTS } from '../core/config';
import { advanceTime, continueStage, cooldownRemaining, createPanicRun, gameFinished, isSurgeAt, nextArrivalAt, nextRivalAt, overflowDeadline, poolCount, score, sealBlock, selectedTransactions, toggleTransaction, type PanicState } from '../core/panic';
import { totalFees, totalSize } from '../core/scoring';
import { dailyChallenge } from '../core/transactions';
import { getLanguage, setLanguage, text } from '../i18n';
import { bitcoinNotes } from '../i18n/learning';
import { createPractice, GUIDE_VERSION, nextPractice, PRACTICE_STEPS, practiceCards, practicePick, practiceReady, practiceRival, practiceSeal, practiceOverflow, practiceTarget, type PracticeState } from './practice';
import { ArcadeAudio } from './audio';
import { createBlockVisual } from './block-visual';
import { RunClock } from './clock';
import { LocalRecords } from './storage';
import { cardLabel, format, makeCard, packingCells, time } from './ui';

type GameScreen = 'title' | 'tutorial' | 'play' | 'stage-clear' | 'result';
type Screen = GameScreen | 'learn';

export class MempoolPanic {
  private readonly listeners = new AbortController();
  private readonly records = new LocalRecords();
  private readonly audio = new ArcadeAudio(this.records.data.sound);
  private challenge = dailyChallenge();
  private screen: Screen = 'title';
  private state?: PanicState;
  private clockBase = 0;
  private get totalScore(): number { return this.state ? score(this.state) : 0; }
  private clock?: RunClock;
  private frame = 0;
  private lastPaint = -1000;
  private poolSignature = '';
  private draftSignature = '';
  private cardNodes = new Map<string, HTMLButtonElement>();
  private visual?: ReturnType<typeof createBlockVisual>;
  private lastWarning = -1;
  private lastArrival = 6;
  private feedbackVisibleUntil = 0;
  private practice: PracticeState = createPractice();
  private learningIndex = 0;
  private learningOrigin: GameScreen = 'title';
  private learningScroll = 0;
  private noteResize?: ResizeObserver;
  private resultSaved?: { previous: number; isBest: boolean };
  private get t() { return text(); }

  constructor(private readonly app: HTMLElement) {
    const signal = this.listeners.signal;
    setLanguage(this.records.data.language);
    app.addEventListener('click', event => this.onClick(event), { signal });
    document.addEventListener('visibilitychange', () => { if (this.screen === 'play') this.tick(true); }, { signal });
    window.addEventListener('pageshow', () => { if (this.screen === 'play') this.tick(true); }, { signal });
    document.addEventListener('keydown', event => {
      if (this.screen === 'play' && event.key.toLowerCase() === 's' && !event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey && !(event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLSelectElement) && !this.app.querySelector('dialog[open]')) { event.preventDefault(); this.seal(); }
      if (event.key === 'Escape' && this.screen === 'learn' && !this.app.querySelector('dialog[open]')) {
        event.preventDefault(); this.returnFromLearning();
      }
    }, { signal });
    this.showTitle();
  }

  destroy(): void { this.listeners.abort(); this.cleanup(); this.audio.destroy(); }

  private header(): string {
    const t = this.t;
    const reading = this.screen === 'learn';
    return `<header class="masthead"><a class="arcade-brand" href="/" ${reading ? 'data-action="back-notes"' : ''} aria-label="${reading ? t.closeNotes : t.homeLabel}"><span class="arcade-mark" aria-hidden="true">▥</span>${t.arcade}</a><span class="edition">${t.edition}</span><div class="header-controls"><button class="utility-button language-button" data-action="language" lang="${getLanguage() === 'en' ? 'ja' : 'en'}" aria-label="${getLanguage() === 'en' ? '日本語に切り替える' : 'Switch to English'}">${getLanguage() === 'en' ? '日本語' : 'EN'}</button><button class="utility-button" data-action="sound" aria-pressed="${this.audio.enabled}" aria-label="${this.audio.enabled ? t.soundOn : t.soundOff}">♪ <span>${t.sound} ${this.audio.enabled ? 'ON' : 'OFF'}</span></button></div></header>`;
  }

  private footer(): string { return `<footer class="app-footer"><span>${this.t.simulation}</span><span class="footer-dots" aria-hidden="true">■ ■ ■</span></footer>`; }
  private cleanup(): void {
    cancelAnimationFrame(this.frame);
    this.noteResize?.disconnect();
    this.visual?.destroy();
    this.visual = undefined;
    this.cardNodes.clear();
    this.app.querySelector('dialog')?.remove();
  }
  private focus(selector: string): void { this.app.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true }); }

  private showTitle(): void {
    this.cleanup();
    this.screen = 'title';
    this.challenge = dailyChallenge();
    this.app.innerHTML = `<div class="app-shell title-shell">${this.header()}
      <main class="title-screen">
        <div class="title-topline"><span class="status-dot"></span><span>${this.t.daily}</span><span class="challenge-date">${this.challenge.date} UTC</span></div>
        <div class="title-hero"><div class="title-copy"><div class="game-number">${this.t.titleEyebrow}</div><h1>MEMPOOL<br><span>PANIC<span class="cursor">_</span></span></h1><p class="tagline">${this.t.tagline}</p><p class="intro">${this.t.intro}</p><div class="title-actions"><button class="primary-button" data-action="play">${this.records.data.guideVersion >= GUIDE_VERSION ? this.t.play : this.t.practice}<span aria-hidden="true">▶</span></button><button class="text-button" data-action="${this.records.data.guideVersion >= GUIDE_VERSION ? 'practice' : 'skip'}">${this.records.data.guideVersion >= GUIDE_VERSION ? this.t.practiceAgain : this.t.play}<span aria-hidden="true">↗</span></button></div><p class="free-note">${this.t.free}</p><button class="text-button title-learn" data-action="learn">${this.t.learn} ↗</button></div>
          <div class="title-art" aria-hidden="true"><div class="pixel-visual" id="title-visual"></div></div></div>
        <div class="rule-strip"><div><strong>${this.t.ninety}</strong><span>${this.t.ninetyLabel}</span></div><span class="strip-cross" aria-hidden="true">×</span><div><strong>${this.t.three}</strong><span>${this.t.threeLabel}</span></div><span class="strip-cross" aria-hidden="true">×</span><div><strong>${this.t.capacity}</strong><span>${this.t.capacityLabel}</span></div><div class="best-readout"><span>${this.t.best}</span><strong>${this.records.data.runs ? this.records.bestStage(this.challenge.date) + ' ' + this.t.clearedUnit : '— — —'}</strong></div></div>
        <div class="title-bottom"><a class="cyan" href="/?prototype=flow">${getLanguage() === 'ja' ? '走って、跳ぶ →' : 'TRY BLOCK RUN →'}</a><a class="cyan" href="/?prototype=timing">${getLanguage() === 'ja' ? '狙って、跳ぶ →' : 'TRY TIMING HOP →'}</a></div>
      </main>${this.footer()}</div>`;
    this.visual = createBlockVisual(this.app.querySelector<HTMLElement>('#title-visual')!, true);
    window.scrollTo(0, 0);
  }

  private showTutorial(): void {
    this.cleanup(); this.screen = 'tutorial';
    const t = this.t, step = this.practice.step, ready = practiceReady(this.practice), copy = t.practiceSteps[step];
    const action = step === 2 ? 'practice-seal' : step === 3 ? 'practice-rival' : 'practice-overflow';
    const actionLabel = step === 2 ? `${t.sealBlock} +20,000` : step === 3 ? t.practiceRivalButton : t.practiceWaitButton;
    this.app.innerHTML = `<div class="app-shell practice-shell panic-practice">${this.header()}<main class="tutorial-screen practice-screen"><div class="section-eyebrow"><span class="cyan">${t.practiceTitle}</span><span>0${step + 1} / 0${PRACTICE_STEPS}</span></div><div class="tutorial-progress">${Array.from({ length: PRACTICE_STEPS }, (_, i) => `<span class="${i <= step ? 'active' : ''}"></span>`).join('')}</div><div class="practice-no-clock">${t.practiceNoClock}</div><h2 class="practice-heading">${copy.title}</h2><p class="tutorial-copy">${copy.body}</p><div class="practice-workspace"><section class="practice-cards" id="practice-cards" aria-label="${t.poolLabel}"></section><section class="practice-block" aria-label="${t.current}"><h3>${t.current}</h3><div class="practice-size"><span>${t.currentSpace}</span><strong id="tutorial-size"></strong></div><div class="packing-meter" id="practice-packing"></div><div class="practice-points"><span>${t.draft}</span><strong id="tutorial-fee"></strong></div><div class="practice-banked"><span>${t.score}</span><strong id="practice-banked">0</strong></div>${step >= 2 ? `<div class="practice-pressure" id="practice-pressure"></div><p class="practice-clock-note">${t.practiceControlled}</p><button class="${step === 2 ? 'primary-button reading-button' : 'secondary-button'} practice-action" data-action="${action}" ${ready ? 'disabled' : ''}>${actionLabel}</button>` : ''}</section></div><p class="tutorial-hint" id="tutorial-hint" role="status"></p><div class="tutorial-actions"><button class="text-button" data-action="skip">${t.tutorialSkip} ↗</button><button class="primary-button reading-button" data-action="tutorial-next" ${ready ? '' : 'disabled'}>${step === PRACTICE_STEPS - 1 ? t.tutorialStart : t.tutorialNext} ▶</button></div><button class="text-button practice-restart" data-action="practice">↻ ${t.practiceRestart}</button></main>${this.footer()}</div>`;
    const grid = this.app.querySelector('#practice-cards')!;
    for (const tx of practiceCards(this.practice)) {
      const card = makeCard(tx); card.dataset.action = 'tutorial-card'; card.disabled = step >= 2; grid.append(card);
    }
    this.paintPractice();
    this.focus(ready ? '[data-action="tutorial-next"]' : step >= 2 ? `[data-action="${action}"]` : '[data-action="tutorial-card"]');
    window.scrollTo(0, 0);
  }

  private paintPractice(rejected = false): void {
    const t = this.t, state = this.practice.game, ready = practiceReady(this.practice), target = practiceTarget(this.practice);
    const selected = selectedTransactions(state);
    this.text('tutorial-size', `${format(totalSize(selected))} / 1,000`);
    this.text('tutorial-fee', `${format(totalFees(selected))} ${t.pointUnit}`);
    this.text('practice-banked', `${format(score(state))} ${t.pointUnit}`);
    this.app.querySelector('#practice-packing')!.innerHTML = packingCells(selected);
    this.app.querySelectorAll<HTMLButtonElement>('[data-action="tutorial-card"]').forEach(card => {
      const selected = state.selectedIds.includes(card.dataset.txId!);
      card.classList.toggle('is-selected', selected); card.classList.toggle('practice-target', card.dataset.txId === target);
      card.setAttribute('aria-pressed', String(selected)); card.querySelector('.tx-state')!.textContent = selected ? '✓' : '+';
    });
    const hint = ready ? t.practiceDone[this.practice.step] : this.practice.step >= 2 ? t.practiceActionHint[this.practice.step - 2] : target === 'A' ? t.pickFirst : target === 'B' ? t.pickB : t.pickC;
    this.text('tutorial-hint', rejected ? t.practiceOverflow : hint);
    this.app.querySelector('#tutorial-hint')!.classList.toggle('practice-success', ready && this.practice.step !== 4);
    this.app.querySelector<HTMLButtonElement>('[data-action="tutorial-next"]')!.disabled = !ready;
    const deadline = overflowDeadline(state);
    this.text('practice-pressure', gameFinished(state) ? t.poolJammed : `${t.pool} ${poolCount(state)} / ${POOL_SLOTS}${deadline === undefined ? '' : ` · ${t.jamIn} ${time(deadline - state.elapsedMs)}`}`);
    this.app.querySelector('#practice-pressure')?.classList.toggle('is-danger', deadline !== undefined);
  }

  private startRun(): void {
    this.records.data.tutorialSeen = true; this.records.save();
    this.challenge = dailyChallenge(); this.state = createPanicRun(this.challenge.seed); this.resultSaved = undefined;
    this.startClock(); this.renderPlay();
  }

  private startClock(): void {
    this.clockBase = this.state!.elapsedMs; this.clock = new RunClock();
    this.lastWarning = -1; this.lastArrival = this.state!.spawnedCount; this.feedbackVisibleUntil = 0;
  }

  private nextStage(): void {
    if (!this.state || this.screen !== 'stage-clear') return;
    this.state = continueStage(this.state).state; this.startClock(); this.renderPlay();
  }

  private renderPlay(): void {
    this.cleanup(); this.screen = 'play';
    this.poolSignature = ''; this.draftSignature = '-'; this.lastPaint = -1000;
    const t = this.t;
    this.app.innerHTML = `<div class="app-shell play-shell panic-shell">${this.header()}<main class="play-screen" aria-label="${t.gameLabel}">
      <div class="game-hud panic-hud"><div class="hud-block"><span class="field-label">${t.stage}</span><strong id="round">01</strong></div><div class="hud-score"><span class="field-label">${t.score}</span><strong id="score">0</strong></div><div class="hud-runtime"><span class="field-label">${t.totalTime}</span><strong id="run-timer">01:00</strong></div></div>
      <div class="panic-pressure" id="panic-pressure"><div class="pressure-heading"><span>${t.pool} <strong id="pool-count">4 / 6</strong></span><strong id="pressure-status">${t.keepRoom}</strong></div><div class="pressure-track" aria-hidden="true">${Array.from({ length: POOL_SLOTS }, () => '<i></i>').join('')}</div><div class="pressure-next"><span id="next-tx"></span><span id="rush-status"></span></div></div>
      <div class="play-grid"><section class="pool-panel" aria-label="${t.poolLabel}"><div class="panel-heading"><h2>${t.panicBoard}</h2><span class="rival-clock">${t.seal} <strong id="seal-timer"></strong></span></div><div class="pool-scroll panic-board" id="pool-scroll"><div class="tx-grid" id="tx-grid">${Array.from({ length: POOL_SLOTS }, (_, i) => `<div class="tx-slot" data-slot="${i}"></div>`).join('')}</div></div></section>
      <aside class="draft-panel" aria-label="${t.draftLabel}"><div class="panel-heading draft-heading"><h2>${t.current}</h2><span class="draft-state" id="draft-state">${t.draftState}</span></div><div class="draft-body"><div class="capacity-readout"><strong id="draft-size">0 <span>/ 1,000</span></strong><span>vB</span></div><div class="capacity-track desktop-capacity"><span id="draft-fill"></span></div><div class="capacity-detail"><span id="free-space"></span><span id="draft-count"></span></div><div class="block-visual" id="block-visual" aria-hidden="true"></div><div class="selected-heading"><span>${t.selectedTx}</span><span>${t.tapRemove}</span></div><div class="draft-transactions" id="draft-transactions"></div></div><div class="draft-fees"><span>${t.draft}</span><strong id="draft-fees">0</strong></div><div class="panic-send"><div class="send-space"><span>${t.currentSpace}</span><strong id="mobile-size">0 / 1,000 vB</strong></div><button class="primary-button seal-button" data-action="seal" disabled><span id="seal-label">${t.sealBlock}</span><strong id="seal-gain">+0</strong><kbd>S</kbd></button><span id="seal-status"></span></div></aside></div>
      <div class="game-bottom"><button class="text-button" data-action="help">? ${t.how}</button><output class="panic-notice" id="feedback" role="status"></output></div>
    </main></div><div class="app-shell play-footer">${this.footer()}</div>`;
    this.visual = createBlockVisual(this.app.querySelector<HTMLElement>('#block-visual')!);
    window.scrollTo(0, 0); this.tick(true);
    const loop = () => { this.tick(); if (this.screen === 'play') this.frame = requestAnimationFrame(loop); };
    if (this.screen === 'play') { this.frame = requestAnimationFrame(loop); this.focus('#tx-grid button'); }
  }

  private handleBoundary(): boolean {
    if (this.state!.status === 'game-over') { this.showResult(); return true; }
    if (this.state!.status === 'stage-clear') { this.audio.play('finish'); this.showStageClear(); return true; }
    return false;
  }

  private tick(force = false): void {
    if (this.screen !== 'play' || !this.state || !this.clock) return;
    const beforeRivals = this.state.rivalBlocks.length;
    const beforePicks = this.state.selectedIds;
    this.state = advanceTime(this.state, this.clockBase + this.clock.read());
    if (this.handleBoundary()) return;
    if (this.state.rivalBlocks.length !== beforeRivals) {
      const taken = this.state.rivalBlocks.slice(beforeRivals).flatMap(block => block.transactions);
      const lost = taken.filter(tx => beforePicks.includes(tx.id)).length;
      this.notice(`${this.t.rivalBanked} · ${taken.length} ${this.t.cardsUnit}${lost ? ` · ${lost} ${this.t.rivalLostPicks}` : ''}`, false, 1800);
      this.audio.play('warning'); force = true;
    }
    const elapsed = this.state.elapsedMs;
    if (!force && elapsed - this.lastPaint < 80) return;
    this.lastPaint = elapsed; this.paintTimers(); this.renderPool(); this.renderDraft();
    if (this.state.spawnedCount !== this.lastArrival) {
      if (this.state.spawnedCount === this.lastArrival + 1) this.audio.play('arrival');
      this.lastArrival = this.state.spawnedCount;
    }
    if (elapsed > this.feedbackVisibleUntil) this.text('feedback', '');
  }

  private text(id: string, value: string): void {
    const el = this.app.querySelector<HTMLElement>(`#${id}`);
    if (el && el.textContent !== value) el.textContent = value;
  }

  private paintTimers(): void {
    const state = this.state!, t = this.t;
    this.text('round', String(state.stage.number).padStart(2, '0'));
    this.text('score', format(score(state))); this.text('run-timer', time(state.stage.endsAtMs - state.elapsedMs));
    const rivalAt = nextRivalAt(state), arrivalAt = nextArrivalAt(state), deadline = overflowDeadline(state);
    this.text('seal-timer', rivalAt === undefined ? '—' : time(rivalAt - state.elapsedMs));
    this.text('next-tx', arrivalAt === undefined ? t.lastArrival : `${t.next} ${time(arrivalAt - state.elapsedMs)}`);
    const pressure = this.app.querySelector<HTMLElement>('#panic-pressure')!;
    const full = poolCount(state) >= POOL_SLOTS;
    pressure.classList.toggle('is-full', full); pressure.classList.toggle('is-danger', deadline !== undefined);
    this.text('pool-count', `${poolCount(state)} / ${POOL_SLOTS}`);
    this.text('pressure-status', deadline === undefined ? full ? t.poolFull : t.keepRoom : `${t.jamIn} ${time(deadline - state.elapsedMs)}`);
    pressure.querySelectorAll('.pressure-track i').forEach((el, index) => el.classList.toggle('filled', index < Math.min(poolCount(state), POOL_SLOTS)));
    this.text('rush-status', isSurgeAt(state.elapsedMs - state.stage.startedAtMs) ? t.surge : state.waitingIds.length ? `${state.waitingIds.length} ${t.waiting}` : t.fixedSlots);
    const seconds = deadline === undefined ? Infinity : Math.ceil((deadline - state.elapsedMs) / 1000);
    if (seconds <= 6 && seconds !== this.lastWarning) this.audio.play('warning');
    this.lastWarning = seconds;
  }

  private renderPool(): void {
    const state = this.state!;
    const signature = state.slots.join(',');
    if (signature !== this.poolSignature) {
      const ids = new Set(state.slots);
      for (const [id, node] of this.cardNodes) if (!ids.has(id)) { node.remove(); this.cardNodes.delete(id); }
      const slots = this.app.querySelectorAll<HTMLElement>('.tx-slot');
      state.slots.forEach((id, index) => {
        const slot = slots[index]; slot.classList.toggle('is-empty', id === null);
        if (id === null) { slot.innerHTML = `<span class="empty-slot-mark" aria-hidden="true">＋</span><span>${this.t.emptySlot}</span>`; return; }
        let node = this.cardNodes.get(id);
        if (!node) { node = makeCard(state.transactions.find(tx => tx.id === id)!); this.cardNodes.set(id, node); }
        if (slot.firstChild !== node) slot.replaceChildren(node);
      });
      this.poolSignature = signature;
    }
    const used = totalSize(selectedTransactions(state));
    for (const [id, node] of this.cardNodes) {
      const selected = state.selectedIds.includes(id);
      const tx = state.transactions.find(tx => tx.id === id)!;
      node.classList.toggle('is-selected', selected); node.setAttribute('aria-pressed', String(selected));
      node.classList.toggle('does-not-fit', !selected && used + tx.sizeVb > BLOCK_CAPACITY);
      node.querySelector('.tx-state')!.textContent = selected ? '✓' : '+';
      node.setAttribute('aria-label', cardLabel(tx));
    }
  }

  private renderDraft(): void {
    const state = this.state!, t = this.t, selected = selectedTransactions(state), fees = totalFees(selected), size = totalSize(selected);
    const cooldown = cooldownRemaining(state);
    this.text('seal-label', cooldown ? `${t.readyIn} ${time(cooldown)}` : t.sealBlock);
    this.text('seal-gain', `+${format(fees)}`);
    this.text('seal-status', cooldown ? t.prepareNext : selected.length ? t.sealFreesRoom : t.selectHint);
    this.app.querySelector<HTMLButtonElement>('[data-action="seal"]')!.disabled = !selected.length || cooldown > 0;
    const signature = state.selectedIds.join(',');
    if (signature === this.draftSignature) return;
    this.draftSignature = signature;
    this.app.querySelector<HTMLElement>('#draft-size')!.innerHTML = `${format(size)} <span>/ 1,000</span>`;
    this.text('mobile-size', `${format(size)} / 1,000 vB`); this.text('draft-fees', `${format(fees)} ${t.pointUnit}`);
    this.text('free-space', `${format(BLOCK_CAPACITY - size)} ${t.room}`);
    this.text('draft-count', `${selected.length} ${t.cardsUnit}`); this.text('draft-state', size === BLOCK_CAPACITY ? t.fullState : t.draftState);
    const fill = this.app.querySelector<HTMLElement>('#draft-fill')!; fill.style.width = `${size / 10}%`; fill.classList.toggle('full', size === BLOCK_CAPACITY);
    const list = this.app.querySelector<HTMLElement>('#draft-transactions')!;
    list.innerHTML = selected.length ? selected.map(tx => `<button class="draft-row" data-action="tx" data-tx-id="${tx.id}" aria-label="${t.tapRemove}: ${cardLabel(tx)}"><span>#${tx.id}</span><span>${tx.sizeVb} <small>vB</small></span><strong>${format(tx.sizeVb * tx.feeRateSatPerVb)}</strong><span class="remove-mark" aria-hidden="true">×</span></button>`).join('') : `<div class="draft-empty"><strong>${t.emptyDraft}</strong><p>${t.emptyHint}</p></div>`;
    this.visual?.update(selected.map(tx => ({ sizeVb: tx.sizeVb, rate: tx.feeRateSatPerVb })));
  }

  private notice(message: string, success: boolean, duration = 1100): void {
    this.text('feedback', message);
    this.app.querySelector('#feedback')?.classList.toggle('is-success', success);
    this.feedbackVisibleUntil = this.state!.elapsedMs + duration;
  }

  private choose(txId: string): void {
    this.tick(true);
    if (this.screen !== 'play' || !this.state) return;
    const result = toggleTransaction(this.state, txId, this.state.elapsedMs); this.state = result.state;
    if (this.handleBoundary()) return;
    if (result.rejection) {
      this.audio.play('error'); const card = this.cardNodes.get(txId);
      card?.classList.remove('is-rejected'); if (card) { void card.offsetWidth; card.classList.add('is-rejected'); }
      this.notice(result.rejection === 'capacity' ? this.t.capacityError : this.t.unavailable, false);
    } else this.audio.play(this.state.selectedIds.includes(txId) ? 'select' : 'remove');
    this.tick(true);
  }

  private seal(): void {
    this.tick(true);
    if (this.screen !== 'play' || !this.state) return;
    const result = sealBlock(this.state, this.state.elapsedMs); this.state = result.state;
    if (this.handleBoundary() || result.rejection) return;
    const block = this.state.blocks.at(-1)!;
    this.audio.play('seal');
    this.notice(`+${format(block.score)} ${this.t.pointUnit} · ${block.transactions.length} ${this.t.sentCards}`, true, 1500);
    this.tick(true);
  }

  private showStageClear(): void {
    this.cleanup(); this.screen = 'stage-clear';
    const state = this.state!, t = this.t;
    const blocks = state.blocks.filter(block => block.stage === state.stage.number);
    this.app.innerHTML = `<div class="app-shell">${this.header()}<main class="stage-clear-screen"><div class="section-eyebrow"><span class="green">${t.stageClear}</span><span>${t.stage} ${state.stage.number}</span></div><h1>${t.clearHeading}</h1><p class="clear-bank">+${format(blocks.reduce((sum, block) => sum + block.score, 0))} <span>${t.pointUnit}</span></p><p class="clear-target">${blocks.length} ${t.blocksSent} · ${t.survivedStage}</p><div class="next-stage-preview"><span>${t.nextStage} ${state.stage.number + 1}</span><strong>${poolCount(state)} ${t.carryCards}</strong><p>${t.nextStageTime}</p></div><button class="primary-button reading-button" data-action="next-stage">${t.nextStageButton} ▶</button><div class="clear-bottom"><span>${t.score}: ${format(score(state))} ${t.pointUnit}</span><button class="text-button" data-action="finish-run">${t.finishRun}</button></div></main>${this.footer()}</div>`;
    this.focus('[data-action="next-stage"]'); window.scrollTo(0, 0);
  }

  private showResult(): void {
    const state = this.state!;
    this.cleanup(); this.screen = 'result';
    const firstDisplay = !this.resultSaved;
    this.resultSaved ??= this.records.record(this.challenge.date, score(state), state.clearedStages);
    const saved = this.resultSaved, t = this.t;
    if (firstDisplay) this.audio.play('finish');
    const lesson = Math.max(0, this.records.data.runs - 1) % bitcoinNotes().length, note = bitcoinNotes()[lesson];
    this.app.innerHTML = `<div class="app-shell result-shell">${this.header()}<main class="result-screen"><div class="result-topline"><span class="${gameFinished(state) ? 'orange' : 'green'}">■ ${gameFinished(state) ? t.gameOver : t.result}</span><span>${this.challenge.date} UTC</span></div><div class="result-head"><div class="section-eyebrow">${t.stagesCleared}</div><h1 class="result-score" id="final-stages">${String(state.clearedStages).padStart(2, '0')}</h1><div class="stage-total"><span>${t.score}</span><strong id="final-score">${format(score(state))}</strong><small>${t.pointUnit}</small></div><div class="result-best ${saved.isBest ? 'new-best' : ''}">${saved.isBest ? '★ ' + t.newBest : `${t.best}: ${this.records.bestStage(this.challenge.date)} ${t.clearedUnit}`}</div><p class="result-feedback">${gameFinished(state) ? t.poolJammed + '<br>' + t.overflowLesson : t.finishedCleanly}</p><p class="result-feedback">${state.blocks.length} ${t.blocksSent} · ${time(state.elapsedMs)} ${t.elapsed}</p></div>${state.blocks.length ? `<ol class="stage-history">${state.blocks.slice(-10).map(block => `<li><span>${t.stage} ${block.stage} · #${block.number}</span><strong>+${format(block.score)}</strong><span>${block.transactions.length} ${t.cardsUnit}</span></li>`).join('')}</ol>` : ''}<div class="result-record"><span>${t.best}</span><strong>${this.records.bestStage(this.challenge.date)} ${t.clearedUnit}</strong><span class="record-note">${this.records.available ? t.local : t.storageOff}</span></div><div class="result-actions"><button class="primary-button" data-action="retry">↻ ${t.retry}<span aria-hidden="true">▶</span></button><button class="secondary-button" data-action="share">${t.share} ↗</button></div><p class="share-status" id="share-status" role="status"></p><div class="learning-card"><span class="field-label cyan">${t.lesson}</span><h2>${note.title}</h2><p>${note.lead}</p><button class="text-button" data-action="learn" data-note="${lesson}">${t.readNote} ↗</button></div><div class="result-bottom"><button class="text-button" data-action="home">← ${t.home}</button><span>${t.sameSeed}</span></div></main>${this.footer()}</div>`;
    this.focus('[data-action="retry"]'); window.scrollTo(0, 0);
  }

  private showHelp(): void {
    if (this.app.querySelector('dialog')) return;
    const dialog = document.createElement('dialog'); dialog.className = 'help-dialog'; dialog.setAttribute('aria-labelledby', 'help-title');
    dialog.innerHTML = `<div class="dialog-heading"><span class="field-label cyan">${this.t.how}</span><button class="utility-button" data-action="close-help" aria-label="${this.t.closeGuide}">×</button></div><h2 class="pixel-heading" id="help-title">${this.t.rulesTitle}</h2>${this.screen === 'play' ? `<p class="clock-notice">${this.t.rulesClock}</p>` : ''}<div class="help-rules">${this.t.rules.map(([number, title, body]) => `<div><span class="orange">${number}</span><div><h3>${title}</h3><p>${body}</p></div></div>`).join('')}</div><button class="text-button help-footnote" data-action="learn">${this.t.learn} ↗</button><button class="primary-button" data-action="close-help">${this.screen === 'play' ? this.t.rulesClose : this.t.gotIt} ▶</button>`;
    dialog.addEventListener('close', () => dialog.remove()); this.app.append(dialog); dialog.showModal();
  }

  private showLearning(index = 0): void {
    const previousTabScroll = this.app.querySelector('.note-topics')?.scrollLeft ?? 0;
    if (this.screen !== 'learn') {
      this.learningOrigin = this.screen;
      this.learningScroll = window.scrollY;
    }
    this.cleanup(); this.screen = 'learn';
    const notes = bitcoinNotes();
    this.learningIndex = Math.max(0, Math.min(notes.length - 1, index));
    const note = notes[this.learningIndex];
    const t = this.t;
    this.app.innerHTML = `<div class="app-shell learning-shell">${this.header()}<main class="learning-screen" aria-label="${t.notesTitle}"><div class="learning-navigation"><div class="learning-toolbar"><button class="secondary-button learning-back" data-action="back-notes">← ${t.closeNotes}</button><span class="field-label">0${this.learningIndex + 1} / 0${notes.length}</span></div><nav class="note-topics" aria-label="${t.notesTitle}">${notes.map((entry, i) => `<button title="${entry.title}" data-action="note" data-note="${i}" aria-current="${i === this.learningIndex ? 'page' : 'false'}">0${i + 1}<span>${t.noteTopics[i]}</span></button>`).join('')}</nav></div>${this.learningOrigin === 'play' ? `<p class="clock-notice">${t.rulesClock}</p>` : ''}<h1 class="learning-title field-label cyan">${t.notesTitle}</h1><article class="bitcoin-note"><h2 id="note-title" tabindex="-1">${note.title}</h2><p class="note-lead">${note.lead}</p>${note.terms ? `<dl class="note-terms">${note.terms.map(entry => `<div><dt>${entry.term}</dt><dd>${entry.definition}</dd></div>`).join('')}</dl>` : ''}${note.steps ? `<ol class="transaction-flow">${note.steps.map(step => `<li><h3>${step.title}</h3><p>${step.body}</p></li>`).join('')}</ol>` : ''}${note.paragraphs.map(paragraph => `<p>${paragraph}</p>`).join('')}${note.example ? `<div class="note-example"><table><thead><tr>${note.example.headings.map(heading => `<th scope="col">${heading}</th>`).join('')}</tr></thead><tbody>${note.example.rows.map(row => `<tr>${row.map(cell => `<td>${cell}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : ''}<div class="note-connection"><span class="field-label cyan">${t.gameConnection}</span><p>${note.connection}</p></div><div class="note-sources"><span>${t.noteSources}</span>${note.sources.map(source => `<a href="${source.url}" target="_blank" rel="noopener noreferrer">${source.label} ↗</a>`).join('')}</div></article><div class="note-pagination"><button class="text-button" data-action="note" data-note="${this.learningIndex - 1}" ${this.learningIndex === 0 ? 'disabled' : ''}>← ${t.previousNote}</button><button class="text-button" data-action="note" data-note="${this.learningIndex + 1}" ${this.learningIndex === notes.length - 1 ? 'disabled' : ''}>${t.nextNote} →</button></div><div class="learning-return"><button class="primary-button reading-button" data-action="back-notes">← ${t.closeNotes}</button></div></main>${this.footer()}</div>`;
    const topics = this.app.querySelector<HTMLElement>('.note-topics')!;
    const current = topics.querySelector<HTMLElement>('[aria-current="page"]')!;
    // Move only the tab strip; keep the page and its header stable.
    topics.scrollLeft = previousTabScroll;
    const centerTab = () => {
      const stripBox = topics.getBoundingClientRect();
      const tabBox = current.getBoundingClientRect();
      topics.scrollLeft += tabBox.left - stripBox.left - (topics.clientWidth - tabBox.width) / 2;
    };
    centerTab();
    this.noteResize = new ResizeObserver(centerTab);
    this.noteResize.observe(topics);
    window.scrollTo(0, 0);
    this.focus('#note-title');
  }

  private returnFromLearning(): void {
    const origin = this.learningOrigin, scroll = this.learningScroll;
    if (origin === 'play') this.renderPlay();
    else if (origin === 'stage-clear') this.showStageClear();
    else if (origin === 'tutorial') this.showTutorial();
    else if (origin === 'result') this.showResult();
    else this.showTitle();
    window.scrollTo(0, scroll);
  }

  private async share(): Promise<void> {
    const message = `MEMPOOL PANIC | ${this.challenge.date} UTC\n${this.state!.clearedStages} ${this.t.clearedUnit} · ${format(this.totalScore)} ${this.t.pointUnit}\n${this.t.tagline}`;
    try {
      if (navigator.share && navigator.canShare?.({ text: message })) await navigator.share({ title: this.t.title, text: message });
      else { await navigator.clipboard.writeText(message); this.text('share-status', this.t.shareCopied); }
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      const status = this.app.querySelector<HTMLElement>('#share-status');
      if (status) { status.textContent = `${this.t.shareFailed}\n${message}`; status.classList.add('share-fallback'); }
    }
  }

  private onClick(event: MouseEvent): void {
    const button = (event.target as HTMLElement).closest<HTMLElement>('[data-action]');
    if (!button || button.hasAttribute('disabled')) return;
    if (button instanceof HTMLAnchorElement) {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
    }
    this.audio.unlock();
    switch (button.dataset.action) {
      case 'sound': {
        const enabled = this.audio.toggle(); this.records.data.sound = enabled; this.records.save();
        this.app.querySelectorAll<HTMLElement>('[data-action="sound"]').forEach(el => {
          el.innerHTML = `♪ <span>${this.t.sound} ${enabled ? 'ON' : 'OFF'}</span>`;
          el.setAttribute('aria-pressed', String(enabled)); el.setAttribute('aria-label', enabled ? this.t.soundOn : this.t.soundOff);
        }); break;
      }
      case 'language': {
        const language = getLanguage() === 'en' ? 'ja' : 'en';
        setLanguage(language); this.records.data.language = language; this.records.save();
        if (this.screen === 'learn') this.showLearning(this.learningIndex);
        else if (this.screen === 'play') this.renderPlay();
        else if (this.screen === 'tutorial') this.showTutorial();
        else if (this.screen === 'result') this.showResult();
        else if (this.screen === 'stage-clear') this.showStageClear();
        else this.showTitle();
        this.focus('[data-action="language"]');
        break;
      }
      case 'practice': this.practice = createPractice(); this.showTutorial(); break;
      case 'play': if (this.records.data.guideVersion >= GUIDE_VERSION) this.startRun(); else { this.practice = createPractice(); this.showTutorial(); } break;
      case 'retry': this.startRun(); break;
      case 'next-stage': if (this.screen === 'stage-clear') this.nextStage(); break;
      case 'finish-run': if (this.screen === 'stage-clear') this.showResult(); break;
      case 'home': this.showTitle(); break;
      case 'skip': this.startRun(); break;
      case 'tutorial-next':
        if (!practiceReady(this.practice)) break;
        if (this.practice.step < PRACTICE_STEPS - 1) { this.practice = nextPractice(this.practice); this.showTutorial(); }
        else { this.records.data.guideVersion = GUIDE_VERSION; this.startRun(); }
        break;
      case 'practice-rival': this.practice = practiceRival(this.practice); this.audio.play('warning'); this.showTutorial(); this.focus('[data-action="tutorial-next"]'); break;
      case 'practice-overflow': this.practice = practiceOverflow(this.practice); this.audio.play('error'); this.showTutorial(); this.focus('[data-action="tutorial-next"]'); break;
      case 'practice-seal': this.practice = practiceSeal(this.practice); this.audio.play('seal'); this.showTutorial(); this.focus('[data-action="tutorial-next"]'); break;
      case 'tutorial-card': {
        const result = practicePick(this.practice, button.dataset.txId!);
        this.practice = result.state;
        this.audio.play(result.rejected ? 'error' : this.practice.game.selectedIds.includes(button.dataset.txId!) ? 'select' : 'remove');
        if (result.rejected) { button.classList.remove('is-rejected'); void button.offsetWidth; button.classList.add('is-rejected'); }
        this.paintPractice(result.rejected);
        break;
      }
      case 'tx': this.choose(button.dataset.txId!); break;
      case 'seal': this.seal(); break;
      case 'help': this.showHelp(); break;
      case 'learn': this.showLearning(Number(button.dataset.note ?? 0)); break;
      case 'note': this.showLearning(Number(button.dataset.note)); break;
      case 'back-notes': this.returnFromLearning(); break;
      case 'close-help': this.app.querySelector<HTMLDialogElement>('dialog')?.close(); break;
      case 'share': void this.share(); break;
    }
  }
}
