import { courierNotes } from './lessons';
export { courierNotes } from './lessons';
import { runCopy, type RunLanguage } from './copy';
import { conceptFigure } from './diagrams';

export function scrollReaderToTop(): void {
  // Replacing a screen in the same document otherwise retains its old scroll.
  window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
}

export function readerContent(language: RunLanguage, selected: number): string {
  const t = runCopy(language), notes = courierNotes(language), index = Math.max(0,Math.min(notes.length-1,selected)), note = notes[index];
  const topics = language === 'ja' ? ['待機場所','承認','手数料','ブロック容量','待ち時間','親子関係'] : ['Mempool','Confirmations','Fees','Block space','Waiting','Parents'];
  return `<main class="learning-screen" aria-label="${t.basics}"><div class="learning-navigation"><div class="learning-toolbar"><button class="secondary-button learning-back" data-run="close-about">← ${t.close}</button><span class="field-label">${index+1} / ${notes.length}</span></div><nav class="note-topics" aria-label="${t.basics}">${notes.map((_,i)=>`<button data-run="note" data-note="${i}" aria-current="${i===index?'page':'false'}">${topics[i]}</button>`).join('')}</nav></div><article class="bitcoin-note"><h2 id="note-title" tabindex="-1">${note.title}</h2><p class="note-lead">${note.lead}</p>${note.id === 'mempool' ? transactionFigure(language) : conceptFigure(note.id, language)}<div class="badger-note"><span class="badger-portrait" aria-hidden="true"></span><div><strong>${t.badgerSays}</strong><p>${note.connection}</p></div></div>${note.paragraphs.map(p=>`<p>${p}</p>`).join('')}<section class="note-explanation" aria-labelledby="note-explanation-title"><h3 id="note-explanation-title">${note.explanation.title}</h3>${note.explanation.paragraphs.map(p=>`<p>${p}</p>`).join('')}${note.terms ? `<dl class="note-terms">${note.terms.map(term=>`<div><dt>${term.term}</dt><dd>${term.definition}</dd></div>`).join('')}</dl>` : ''}${note.example ? `<div class="note-example"><table><thead><tr>${note.example.headings.map(h=>`<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${note.example.rows.map(row=>`<tr>${row.map(c=>`<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : ''}</section><div class="note-sources"><span>${t.sources}</span>${note.sources.map(s=>`<a href="${s.url}" target="_blank" rel="noopener noreferrer">${s.label} ↗</a>`).join('')}</div></article><div class="note-pagination"><button class="text-button" data-run="note" data-note="${index-1}" ${index===0?'disabled':''}>← ${t.previous}</button><button class="text-button" data-run="note" data-note="${index+1}" ${index===notes.length-1?'disabled':''}>${t.nextPage} →</button></div><div class="learning-return"><button class="primary-button reading-button" data-run="close-about">← ${t.close}</button></div></main>`;
}

function transactionFigure(language: RunLanguage): string {
  const ja = language === 'ja';
  return `<figure class="tx-explainer" aria-label="${ja ? '青い封筒がTX。左のメモリプールで待ち、右のブロックに入ると1承認' : 'Blue envelopes represent TXs: waiting in the mempool, then included in a block for one confirmation'}"><div class="tx-explainer-flow"><div><svg viewBox="0 0 120 88" aria-hidden="true" class="tx-drawing"><path class="tray-top" d="M14 68H98L108 58H24Z"/><path class="tray-face" d="M14 68H98V80H14Z"/><path class="envelope-outline" d="M29 18H87V61H29Z"/><path class="envelope-body" d="M33 22H83V57H33Z"/><path class="envelope-flap" d="M33 22L58 42L83 22Z"/><text x="58" y="14">TX</text></svg><strong>MEMPOOL</strong><span>${ja ? 'ブロックに入る前' : 'WAITING FOR A BLOCK'}</span></div><span class="tx-explainer-arrow" aria-hidden="true">→</span><div><svg viewBox="0 0 120 88" aria-hidden="true" class="tx-drawing"><path class="block-top" d="M22 22L38 6H104L88 22Z"/><path class="block-side" d="M88 22L104 6V65L88 81Z"/><path class="block-face" d="M22 22H88V81H22Z"/><path class="envelope-outline" d="M35 36H75V66H35Z"/><path class="envelope-body" d="M38 39H72V63H38Z"/><path class="envelope-flap" d="M38 39L55 53L72 39Z"/></svg><strong>BLOCK</strong><span>${ja ? '記録に入って1承認' : 'RECORDED · 1 CONFIRMATION'}</span></div></div><figcaption>${ja ? '青い封筒は、ゲーム中のトランザクションの目印。TXはtransactionの略です。' : 'The blue envelope is our in-game transaction symbol. TX is short for transaction.'}</figcaption></figure>`;
}

export function showSelectedTopic(root: HTMLElement): void {
  const topics = root.querySelector<HTMLElement>('.note-topics'), active = root.querySelector<HTMLElement>('.note-topics [aria-current=page]');
  if (!topics || !active) return;
  const left = active.offsetLeft - topics.offsetLeft, right = left + active.offsetWidth;
  if (left < topics.scrollLeft) topics.scrollLeft = left;
  else if (right > topics.scrollLeft + topics.clientWidth) topics.scrollLeft = Math.max(0,right-topics.clientWidth);
}
