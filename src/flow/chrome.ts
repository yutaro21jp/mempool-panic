import { runCopy, type RunLanguage } from './copy';
import {supportButton} from './sharing';

export function header(language: RunLanguage, sound: boolean): string {
  const t = runCopy(language);
  return `<header class="masthead arcade-header"><a class="arcade-brand" href="/" data-run="home"><span class="arcade-mark" aria-hidden="true">▥</span>21 SATS ARCADE</a><span class="edition">NO. 001 / BITCOIN ARCADE</span><div class="header-controls"><button class="utility-button" data-run="language" aria-label="${t.language}">${language === 'en' ? '日本語' : 'EN'}</button><button class="utility-button" data-run="sound" aria-pressed="${sound}">SOUND ${sound ? 'ON' : 'OFF'}</button></div></header>`;
}
export function footer(language: RunLanguage): string {
  const t = runCopy(language);
  return `<footer class="app-footer"><span>${t.footer}</span><div class="footer-links">${supportButton(language)}<button class="footer-learn" data-run="about">${t.basics} ↗</button></div><p class="footer-feedback"><span>${t.feedback}</span><a href="https://github.com/yutaro21jp/mempool-panic/issues" target="_blank" rel="noopener noreferrer">${t.feedbackLink} ↗</a></p></footer>`;
}
