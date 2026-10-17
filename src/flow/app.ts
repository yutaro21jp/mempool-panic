import { advanceCourier, batchSize, COURIER_RULES, createCourier, isRushSection, jumpCourier, oldestConfirmations, rushAhead, waitingCount, type CourierState } from '../core/courier';
import { DonationLauncher } from '../donate/launcher';
import { resultActions } from './sharing';
import { ArcadeAudio } from '../game/audio';
import { runCopy } from './copy';
import { header, footer } from './chrome';
import { readerContent, scrollReaderToTop, showSelectedTopic } from './reader';
import { RunRecords } from './records';
import { RunRenderer } from './render';
import { clearNoteLocation, noteFromLocation, setGameLocation, setNoteLocation } from './routes';
import { effectKind, type TxEffect } from '../core/tx-effects';
import { howToPlay } from './instructions';
import { ScorePanel } from '../score/panel';
import { randomEffectSeed, randomHex } from '../score/client';
import { runContext, type RunTicket } from '../score/contracts';
import { arcadeIcon } from './buttons';
import { CITY_DELIVERIES, cityForDeliveries, cityName, readSceneryCity, rememberSceneryCity } from './cities';

type Phase = 'ready' | 'play' | 'paused' | 'over' | 'about';

export class BlockRun {
  private readonly listeners = new AbortController();
  private readonly records = new RunRecords(COURIER_RULES);
  private readonly audio = new ArcadeAudio(this.records.sound);
  private state: CourierState = createCourier();
  private previousBest=this.records.best;
  private newBest=false;
  private readonly donations:DonationLauncher;
  private readonly startingCity=readSceneryCity();
  private cityOrigin=0;
  private get currentCity() {return cityForDeliveries(this.state.confirmations,this.startingCity).id;}
  private phase: Phase = 'ready';
  private aboutOrigin: Phase = 'ready';
  private note = 0;
  private readonly scorePanel = new ScorePanel();
  private runTicket?: Promise<RunTicket | undefined>;
  private runNumber = 0;
  private runDate = runContext().date;
  private renderer?: RunRenderer;
  private resize?: ResizeObserver;
  private frame = 0;
  private activeMs = 0;
  private startedAt = 0;
  private heldKeys = new Set<string>();
  private pointer?: number;
  private feedbackUntil = -1;
  private flowSignature = '';
  private reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private get t() { return runCopy(this.records.language); }

  constructor(private readonly root: HTMLElement, autoStart = false) {
    this.donations=new DonationLauncher(root,()=>this.records.language,()=>this.pause());
    setGameLocation();
    const signal = this.listeners.signal;
    root.addEventListener('click', event => this.click(event), { signal });
    root.addEventListener('pointerdown', event => {
      const target = event.target instanceof Element ? event.target : null;
      if(!target?.closest('[data-run=sound]'))this.audio.unlock();
      const control = target?.closest('button, a, input, select, textarea, [data-run]');
      if (!target?.closest('.run-main') || (control && !control.matches('[data-run=jump]')) || this.phase !== 'play' || this.pointer !== undefined || (event.pointerType === 'mouse' && event.button !== 0)) return;
      event.preventDefault(); this.pointer = event.pointerId;
      try { root.setPointerCapture?.(event.pointerId); } catch { /* No active pointer in synthetic events. */ }
      this.jump();
    }, { signal });
    const release = (event: PointerEvent) => { if (event.pointerId === this.pointer) this.pointer = undefined; };
    window.addEventListener('pointerup', release, { signal });
    window.addEventListener('pointercancel', release, { signal });
    root.addEventListener('lostpointercapture', release, { signal });
    document.addEventListener('keydown', event => this.key(event), { signal });
    document.addEventListener('keyup', event => this.heldKeys.delete(event.code), { signal });
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.pause(); }, { signal });
    window.addEventListener('blur', () => this.pause(), { signal });
    window.addEventListener('resize', () => showSelectedTopic(root), { signal });
    const navigate = () => {
      const note = noteFromLocation();
      if (note !== undefined) {
        if (this.phase === 'play') this.pause();
        if (this.phase !== 'about') this.aboutOrigin = this.phase;
        if (this.phase !== 'about' || this.note !== note) { this.note = note; this.phase = 'about'; this.renderShell(); }
      } else if (this.phase === 'about') { this.phase = this.aboutOrigin; this.renderShell(); }
    };
    window.addEventListener('popstate', navigate, { signal });
    window.addEventListener('hashchange', navigate, { signal });
    matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', event => { this.reducedMotion = event.matches; }, { signal });
    const initialNote = noteFromLocation();
    if (initialNote !== undefined) { this.note = initialNote; this.phase = 'about'; this.renderShell(); }
    else if (autoStart) this.start(); else this.renderShell();
    this.frame = requestAnimationFrame(() => this.tick());
  }

  destroy(): void { this.listeners.abort(); cancelAnimationFrame(this.frame); this.resize?.disconnect(); this.scorePanel.destroy();this.donations.destroy(); this.audio.destroy(); }

  private renderShell(): void {
    this.audio.music(this.phase==='play'?(isRushSection(this.state.landedIndex)?'panic':'run'):this.phase==='ready'?'title':'none');
    document.documentElement.lang = this.records.language;
    this.resize?.disconnect(); this.renderer = undefined;
    this.feedbackUntil = -1; this.flowSignature = '';
    const t = this.t;
    this.scorePanel.mount(null,this.records.language);
    if (this.phase === 'about') {
      this.root.innerHTML = `<div class="app-shell run-shell">${header(this.records.language, this.audio.enabled)}${readerContent(this.records.language, this.note)}${footer(this.records.language)}</div>`;
      showSelectedTopic(this.root); return;
    }
    this.root.innerHTML = `<div class="app-shell run-shell courier-shell">
      ${header(this.records.language, this.audio.enabled)}
      <main class="run-main ${this.phase === 'play' ? 'is-playing' : ''}" aria-label="${t.screen}">
        <div class="run-heading"><h1>MEMPOOL <span>PANIC</span></h1><p class="run-location" id="courier-city">${cityName(this.currentCity,this.records.language)}</p></div>
        <section class="run-cabinet">
          <div class="run-hud"><div class="run-score"><span>${t.blocks}</span><strong id="run-score"></strong></div><div class="run-best"><span id="run-best-label">${t.best}</span><strong id="run-best"></strong></div><button class="utility-button" data-run="pause" ${this.phase === 'play' ? '' : 'disabled'}>${t.pause} Ⅱ</button></div>
          <div class="courier-flow" aria-label="${t.flowLabel}"><div class="courier-wait"><span class="courier-envelope" aria-hidden="true"></span><span><strong>${t.waitingTitle}</strong><small id="courier-pending"></small></span></div><span class="courier-arrow" aria-hidden="true">→</span><div class="courier-target"><span class="courier-block-icon" aria-hidden="true">₿</span><span><strong id="courier-block-title"></strong><small id="courier-included"></small></span></div></div>
          <div class="courier-phase"><span id="courier-load"></span><strong id="courier-rush"></strong><span id="courier-streak"></span><div class="run-feedback" id="run-feedback" aria-hidden="true" hidden></div></div>
          <div class="run-stage"><canvas aria-hidden="true"></canvas><button class="run-hit" data-run="jump" tabindex="-1" aria-label="${t.stageLabel}" ${this.phase === 'play' ? '' : 'disabled'}></button><div id="courier-effect" class="courier-effect" hidden></div></div>
          <div class="run-controls ${this.phase === 'play' ? '' : 'is-idle'}" aria-hidden="${this.phase !== 'play'}" ${this.phase === 'play' ? '' : 'inert'}><button class="primary-button arcade-button run-jump" data-run="jump" ${this.phase === 'play' ? '' : 'disabled'}>${arcadeIcon('jump')}<span class="arcade-button-label">${t.jump}</span><span class="arcade-key" aria-hidden="true">SPACE</span></button><p>${t.controls}</p></div>
          <div id="run-overlay" class="run-overlay"></div>
          <p id="run-announcement" class="sr-only" role="status" aria-live="polite"></p>
        </section>
        ${this.receipt()}
        ${this.phase === 'play' ? '' : howToPlay(this.records.language)}
        <div class="run-under"><p>${t.fixed} ${this.runDate} UTC<span id="courier-distance"></span><span>${this.records.available ? t.storage : t.noStorage}</span></p></div>
      </main>${footer(this.records.language)}</div>`;
    this.renderer = new RunRenderer(this.root.querySelector('canvas')!);
    this.resize = new ResizeObserver(() => { this.renderer?.resize(); this.draw(); });
    this.resize.observe(this.root.querySelector('.run-stage')!);
    this.overlay(); this.paintCourier(); this.draw();
    this.scorePanel.mount(this.root.querySelector('#score-panel'),this.records.language,this.root.querySelector<HTMLElement>('#score-notes'));
  }

  private overlay(): void {
    const overlay = this.root.querySelector<HTMLElement>('#run-overlay')!, t = this.t;
    overlay.hidden = this.phase === 'play';
    if (this.phase === 'play') { overlay.innerHTML = ''; return; }
    const ready = this.phase === 'ready', over = this.phase === 'over';
    const replay=`<button class="primary-button arcade-button run-retry" data-run="${ready ? 'start' : over ? 'retry' : 'resume'}">${arcadeIcon(over ? 'retry' : 'jump')}<span class="arcade-button-label">${ready ? t.play : over ? t.retry : t.resume}</span></button>`;
    const scorePanel='<section id="score-panel" class="score-post score-post-in-game" hidden></section>';
    const actions=over?`<div class="run-result-choices"><div class="run-score-action-slot">${scorePanel}</div>${replay}</div><div id="score-notes" class="run-score-notes" hidden></div>${resultActions(this.records.language,this.state.score,this.state.delivered,this.newBest)}<button class="text-button run-result-learn" data-run="about">${t.basics} ↗</button>`:`${replay}${scorePanel}`;
    overlay.innerHTML = `<div class="run-prompt${over && this.newBest?' has-new-best':''}"><h2 id="run-prompt-title" tabindex="-1" class="${over && this.newBest?'run-new-best':''}">${over && this.newBest?arcadeIcon('star'): ''}${ready ? t.ready : over ? this.newBest?t.newBest:t.over : t.paused}</h2>${over ? '' : `<p>${ready ? t.readyCopy : t.pauseCopy}</p>`}${over ? `<div class="run-final"><div><span>SCORE</span><strong>${this.state.score}</strong></div><div><span>${t.best}</span><strong>${Math.max(this.state.score,this.records.best)}</strong></div></div><small class="courier-still-waiting">${this.state.delivered} TX + ${this.state.bonusPoints} ${t.bonus}<br>${waitingCount(this.state)} ${t.pendingEnd}</small>` : ''}${actions}${ready ? `<small>${t.shortControls}</small>` : ''}</div>`;
    this.focus(over?'#run-prompt-title':'#run-overlay .primary-button');
  }
  private focus(selector: string): void { this.root.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true }); }
  private announce(message: string): void { const target = this.root.querySelector('#run-announcement'); if (target) target.textContent = message; }
  private elapsed(): number { return Math.floor(this.activeMs + (this.phase === 'play' ? Math.max(0, performance.now() - this.startedAt) : 0)); }
  private start(): void {
    const seed = randomEffectSeed();
    this.runDate=runContext().date; this.runNumber++;this.previousBest=this.records.best;this.newBest=false;
    this.scorePanel.beginRun();
    // Bind the seed as play starts, without waiting for the optional score API.
    this.runTicket=this.scorePanel.client.start(randomHex(),seed).then(ticket=>ticket.effectSeed===seed && ticket.rulesVersion===COURIER_RULES?ticket:undefined).catch(()=>undefined);
    this.state = createCourier(seed); this.cityOrigin=0;this.activeMs = 0; this.startedAt = performance.now(); this.phase = 'play';
    this.heldKeys.clear(); this.pointer = undefined;
    this.audio.unlock(); this.audio.play('select'); this.renderShell(); this.focus('.run-jump');
  }
  private feedback(message: string, confirmed = false): void {
    const target = this.root.querySelector<HTMLElement>('#run-feedback'); if (!target) return;
    target.textContent = message; target.className = `run-feedback${confirmed ? ' is-confirmed' : ''}`;
    this.feedbackUntil = this.state.elapsedMs + (confirmed ? 1000 : 500);
  }
  private sync(): void {
    if (this.phase !== 'play') return;
    const before = this.state;
    this.state = advanceCourier(before, this.elapsed());
    if(Math.floor(this.state.confirmations/CITY_DELIVERIES)!==Math.floor(before.confirmations/CITY_DELIVERIES))this.cityOrigin=this.state.x-80;
    const beatBest=!this.newBest && this.state.score>this.previousBest;
    if(beatBest)this.newBest=true;
    if (this.state.confirmations > before.confirmations) {
      const last = this.state.deliveries.at(-1)!;
      this.feedback(beatBest?this.t.newBest:last.complete ? `${this.t.fullLoad} +${last.bonus} ${this.t.bonus}` : `${last.transactions.length} ${this.t.delivery} · 1 ${this.t.confirmationUnit}`, true);
      this.audio.play(beatBest || last.complete ? 'finish' : 'seal'); this.announce(`${beatBest?this.t.newBest+' ':''}${last.transactions.length} ${this.t.delivery}. ${this.state.score} SCORE`);
    } else if (isRushSection(this.state.landedIndex) && !isRushSection(before.landedIndex)) {
      this.feedback(`${this.t.rush} · ${this.t.rushHint}`); this.audio.play('warning'); this.announce(this.t.rush);
    } else if (this.state.lastPickupAt > before.lastPickupAt) {
      this.feedback(`+${this.state.lastPickupCount} TX`); this.audio.play('select');
    }
    this.paintCourier();
    if (this.state.status === 'game-over') {
      this.activeMs = this.state.elapsedMs; this.phase = 'over'; this.heldKeys.clear(); this.pointer = undefined;
      this.records.best = Math.max(this.records.best, this.state.score); this.records.save();
      this.audio.play('error'); this.renderShell(); this.announce(`${this.t.over} ${this.state.score} SCORE`);
      const completed=this.state, runNumber=this.runNumber;
      void this.runTicket?.then(ticket=>{
        if(runNumber!==this.runNumber)return;
        if(ticket) void this.scorePanel.offer({ticket,finish:{runId:ticket.id,endAtMs:completed.elapsedMs,events:completed.events},score:completed.score});
        else this.scorePanel.unavailable();
      });
    }
  }
  private jump(): void {
    if (this.phase !== 'play') return;
    this.audio.unlock(); this.sync(); if (this.phase !== 'play') return;
    const jumps = this.state.jumps;
    this.state = jumpCourier(this.state, this.elapsed());
    if (this.state.jumps > jumps) this.audio.play('arrival'); this.draw();
  }
  private pause(): void {
    if (this.phase !== 'play') return;
    this.sync(); if (this.phase !== 'play') return;
    this.activeMs = this.elapsed(); this.phase = 'paused'; this.heldKeys.clear(); this.pointer = undefined; this.renderShell();
  }
  private resume(): void {
    if (document.hidden || this.phase !== 'paused') return;
    this.startedAt = performance.now(); this.phase = 'play'; this.audio.unlock(); this.renderShell(); this.focus('.run-jump');
  }
  private key(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if(!(event.target instanceof Element && event.target.closest('[data-run=sound]')))this.audio.unlock();
    if (event.key === 'Escape') { if (this.phase === 'about') this.closeAbout(); else this.pause(); return; }
    if (!['Space', 'ArrowUp', 'KeyW'].includes(event.code) || this.phase !== 'play') return;
    if (event.target instanceof Element && event.target.closest('.masthead, .run-under, .app-footer, [data-run=pause]')) return;
    event.preventDefault(); if (event.repeat || this.heldKeys.has(event.code)) return;
    this.heldKeys.add(event.code); this.jump();
  }
  private click(event: MouseEvent): void {
    const target = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-run]') : null;
    const action = target?.dataset.run; if (!action) return;
    if (action === 'jump') { if (event.detail === 0) this.jump(); return; }
    if (action === 'home' && this.phase !== 'about') return;
    event.preventDefault();
    switch (action) {
      case 'start': case 'retry': this.start(); break;
      case 'pause': this.pause(); break;
      case 'resume': this.resume(); break;
      case 'home': case 'close-about': this.closeAbout(); break;
      case 'language':
        this.sync(); this.records.language = this.records.language === 'en' ? 'ja' : 'en'; this.records.save(); this.renderShell(); this.focus('[data-run=language]'); break;
      case 'sound':
        this.records.sound = this.audio.toggle(); this.records.save();
        target!.textContent = `SOUND ${this.audio.enabled ? 'ON' : 'OFF'}`; target!.setAttribute('aria-pressed', String(this.audio.enabled)); break;
      case 'about':
        if (this.phase === 'about') break;
        if (this.phase === 'play') this.pause();
        this.aboutOrigin = this.phase; this.phase = 'about'; setNoteLocation(this.note); this.renderShell(); this.focus('#note-title'); scrollReaderToTop(); break;
      case 'note':
        this.note = Math.max(0, Math.min(5, Number(target!.dataset.note) || 0)); setNoteLocation(this.note, true); this.renderShell(); this.focus('.note-topics [aria-current=page]'); scrollReaderToTop(); break;
    }
  }
  private closeAbout(): void { if (this.phase === 'about') { clearNoteLocation(); this.phase = this.aboutOrigin; this.renderShell(); scrollReaderToTop(); } }
  private effectLabel(effect: TxEffect): string {
    const kind = effectKind(effect), symbol = { fast: '»', slow: '«', large: '+', small: '−' }[kind];
    return `${symbol} ${this.t[kind]}${effect.level === 2 ? ' ×2' : ''}`;
  }
  private paintCourier(): void {
    const state = this.state, t = this.t, last = state.deliveries.at(-1), depth = oldestConfirmations(state);
    if(this.phase==='play')this.audio.music(isRushSection(state.landedIndex)?'panic':'run');
    const signature = `${state.pending.length}:${state.leftWaiting}:${last?.block}:${state.blocks}:${depth}:${state.score}:${state.deliveryStreak}:${state.effect?.tempo}:${state.effect?.body}:${state.effect?.level}:${state.queuedEffect?.tempo}:${state.queuedEffect?.body}:${state.queuedEffect?.level}`;
    if (signature === this.flowSignature) return; this.flowSignature = signature;
    const set = (id: string, value: string) => { const element = this.root.querySelector(`#${id}`); if (element) element.textContent = value; };
    set('courier-city',cityName(this.currentCity,this.records.language));rememberSceneryCity(this.currentCity);
    set('run-best-label',t.best);
    this.root.querySelector('.run-best')?.classList.toggle('is-new-best',this.newBest);
    set('run-score', String(state.score).padStart(2, '0')); set('run-best', String(Math.max(this.records.best, state.score)).padStart(2, '0'));
    set('courier-pending', `${waitingCount(state)} ${t.pendingUnit}`);
    set('courier-block-title', t.nextBlockTitle);
    set('courier-included', `${state.pending.length} ${t.nextBlockCount}`);
    const effect = state.queuedEffect ?? state.effect;
    const badge = this.root.querySelector<HTMLElement>('#courier-effect');
    if (badge) { badge.hidden = !effect || this.phase !== 'play'; badge.dataset.effect = effect ? effectKind(effect) : ''; badge.textContent = effect ? `${state.queuedEffect ? this.t.effectNext + ': ' : ''}${this.effectLabel(effect)}` : ''; }
    set('courier-load', `${t.load} ${state.pending.length}/${batchSize(state.landedIndex)}`);
    set('courier-streak', state.deliveryStreak ? `${t.streak} ×${state.deliveryStreak}` : '');
    set('courier-rush', isRushSection(state.landedIndex) ? t.rush : rushAhead(state) ? t.rushAhead : '');
    set('courier-distance', `${t.distance}: ${state.blocks}`);
    this.root.querySelector('.run-cabinet')?.classList.toggle('is-rush', isRushSection(state.landedIndex));
    this.root.querySelector('.run-cabinet')?.classList.toggle('is-warning', rushAhead(state));
  }
  private receipt(): string {
    if (this.phase !== 'over') return '';
    const state = this.state, t = this.t, last = state.deliveries.at(-1);
    return `<section class="courier-receipt"><div><h2>${t.receipt}${last ? ' #' + last.block : ''}</h2><p>${waitingCount(state)} ${t.pendingEnd}</p></div>${last ? `<table><thead><tr><th>TX</th><th>vB × sat/vB</th><th>sats</th></tr></thead><tbody>${last.transactions.map((tx, i) => `<tr><td>${i + 1}</td><td>${tx.sizeVb} × ${tx.feeRate}</td><td>${tx.fee.toLocaleString('en-US')}</td></tr>`).join('')}</tbody><tfoot><tr><td colspan="2">${t.fee}</td><td>${last.fees.toLocaleString('en-US')}</td></tr></tfoot></table>` : `<p>${t.pendingLesson}</p>`}${last ? `<p class="courier-depth-summary">${t.oldest}: ${oldestConfirmations(state)} ${t.confirmationUnit} · ${t.deeperLesson}</p>` : ''}<p class="courier-fee-note">${t.feeNote}</p></section>`;
  }
  private draw(): void {
    this.renderer?.draw(this.state, this.phase === 'play', this.reducedMotion,{city:this.currentCity,landmarkDistance:this.state.x-80-this.cityOrigin});
    const feedback = this.root.querySelector<HTMLElement>('#run-feedback');
    if (feedback) feedback.hidden = this.phase !== 'play' || this.state.elapsedMs > this.feedbackUntil;
  }
  private tick(): void { this.sync(); this.draw(); this.frame = requestAnimationFrame(() => this.tick()); }
}
