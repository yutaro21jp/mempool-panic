import type {RunLanguage} from '../flow/copy';
import {arcadeIcon} from '../flow/buttons';
import type {LeaderboardEntry} from './contracts';
import {scoreCopy} from './copy';

const escape=(value:unknown)=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));

/** One scoreboard for the public page and the result dialog. Names are plain text. */
export function leaderboardView(entries:LeaderboardEntry[],language:RunLanguage,currentRunId?:string):string {
  const t=scoreCopy(language);
  return `<div class="leaderboard-table arcade-scoreboard"><div class="scoreboard-marquee">${arcadeIcon('star')}<span>HIGH SCORES</span><small>${t.allTime}</small></div>${entries.length?`<table><thead><tr><th scope="col">${t.rank}</th><th scope="col">${t.nickname}</th><th scope="col">SCORE</th></tr></thead><tbody>${entries.map(entry=>`<tr data-rank="${escape(entry.rank)}"${entry.runId===currentRunId?' aria-current="true"':''}><td><span class="scoreboard-rank">${escape(String(entry.rank).padStart(2,'0'))}</span></td><td><span class="scoreboard-name">${escape(entry.nickname)}</span>${entry.runId===currentRunId?`<small class="scoreboard-yours">${t.yourEntry}</small>`:''}</td><td><strong class="scoreboard-score">${escape(String(entry.score).padStart(2,'0'))}</strong></td></tr>`).join('')}</tbody></table>`:`<p class="scoreboard-empty">${t.empty}</p>`}</div>`;
}
