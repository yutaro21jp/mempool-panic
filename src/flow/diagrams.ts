import type { RunLanguage } from './copy';

const envelope = `<svg class="parent-envelope" viewBox="0 0 80 54" aria-hidden="true"><path class="envelope-outline" d="M8 6H72V50H8Z"/><path class="envelope-body" d="M12 10H68V46H12Z"/><path class="envelope-flap" d="M12 10L40 33L68 10Z"/></svg>`;
const cube = (x: number, y: number, tx = false) => `<g transform="translate(${x} ${y})"><path class="block-top" d="M0 10L12 0H60L48 10Z"/><path class="block-side" d="M48 10L60 0V48L48 58Z"/><path class="block-face" d="M0 10H48V58H0Z"/>${tx ? '<path class="envelope-outline" d="M10 23H38V43H10Z"/><path class="envelope-body" d="M12 25H36V41H12Z"/><path class="envelope-flap" d="M12 25L24 35L36 25Z"/>' : ''}</g>`;

/** Static teaching diagrams, separate from game mechanics and animation. */
export function conceptFigure(id: string, language: RunLanguage): string {
  const ja = language === 'ja';
  let body = '', caption = '';
  switch (id) {
    case 'confirmations':
      body = `<svg class="concept-drawing confirmation-drawing" viewBox="0 0 340 146" aria-hidden="true"><path class="diagram-link" d="M76 47H138M198 47H260"/>${cube(16,18,true)}${cube(138,18)}${cube(260,18)}<text x="40" y="12" class="diagram-key">${ja ? 'このTX' : 'THIS TX'}</text><text x="40" y="101">1 ${ja ? '承認' : 'CONF'}</text><text x="162" y="101">2 ${ja ? '承認' : 'CONF'}</text><text x="284" y="101">3 ${ja ? '承認' : 'CONF'}</text><path class="diagram-link" d="M40 112H284M278 108L284 112L278 116"/><text x="162" y="132" class="diagram-small">${ja ? '後にブロックがつながるたびに増える' : 'LATER BLOCKS ADD CONFIRMATIONS'}</text></svg>`;
      caption = ja ? 'TXは最初のブロックに残ったまま。次のブロックがつながると2承認、さらに次で3承認になります。' : 'The TX stays in its first block. One later block makes two confirmations; another makes three.';
      break;
    case 'fees':
      body = `<div class="fee-diagram"><div class="fee-diagram-head"><span>${ja ? '同じサイズのTX' : 'SAME-SIZE TXs'}</span><span>${ja ? '手数料率' : 'FEE RATE'}</span><span>${ja ? '混雑していると' : 'WHEN BUSY'}</span></div>${[false,true].map(high=>`<div class="fee-diagram-row"><span>${envelope}</span><span>${ja ? (high ? '高い' : '低い') : (high ? 'HIGHER' : 'LOWER')}</span><strong>${ja ? (high ? '選ばれやすい' : '待つことがある') : (high ? 'MORE LIKELY TO BE CHOSEN' : 'MAY WAIT LONGER')}</strong></div>`).join('')}</div>`;
      caption = ja ? '封筒の大きさが同じなら、手数料率が高い方が選ばれやすくなります。次のブロックに入る保証ではありません。' : 'For TXs of the same size, a higher fee rate makes inclusion more attractive. It does not guarantee the next block.';
      break;
    case 'space':
      body = `<div class="space-diagram">${[8,4].map((count,i)=>`<div><strong>${ja ? (i ? '大きいTX' : '小さいTX') : (i ? 'LARGER TXs' : 'SMALLER TXs')}</strong><div class="space-block space-block-${count}" aria-hidden="true">${Array.from({length:count},()=>'<span></span>').join('')}</div><small>${ja ? (i ? '入る件数は少なくなる' : '多くの件数が入る') : (i ? 'FEWER FIT' : 'MORE FIT')}</small></div>`).join('')}</div>`;
      caption = ja ? 'オレンジの枠は同じ広さのブロック、青い一つ一つがTXです。大きなTXは、その分だけ多くの場所を使います。' : 'The orange blocks have equal space. Each blue tile is a TX. Larger TXs take up more of that space.';
      break;
    case 'time':
      body = `<svg class="concept-drawing timing-drawing" viewBox="0 0 340 146" aria-hidden="true"><path class="diagram-link" d="M30 88H306M30 84V92M78 84V92M302 84V92"/>${[18,66,290].map(x=>`<g transform="translate(${x} 25)"><path class="block-top" d="M0 6L6 0H30L24 6Z"/><path class="block-side" d="M24 6L30 0V26L24 32Z"/><path class="block-face" d="M0 6H24V32H0Z"/></g>`).join('')}<text x="54" y="76" class="diagram-key">3 min</text><text x="190" y="76" class="diagram-key">14 min</text><text x="30" y="110">0</text><text x="78" y="110">3</text><text x="302" y="110">17</text><text x="166" y="132" class="diagram-small">${ja ? '経過時間（分）・間隔の一例' : 'ELAPSED MINUTES · ONE POSSIBLE SEQUENCE'}</text></svg>`;
      caption = ja ? 'これは間隔の一例。平均は約10分でも、毎回10分後にできるわけではありません。高い手数料を払っても、採掘そのものは速くなりません。' : 'An example sequence. Blocks average about ten minutes apart, but do not follow a ten-minute timer. Higher fees do not speed up mining.';
      break;
    case 'parents':
      body = `<div class="parent-diagram"><div>${envelope}<strong>${ja ? 'BTCを受け取る' : 'RECEIVE BITCOIN'}</strong><span>${ja ? '親のTX' : 'PARENT TX'}</span></div><span class="tx-explainer-arrow" aria-hidden="true">→</span><div>${envelope}<strong>${ja ? 'その分を次の人へ送る' : 'SEND THOSE COINS ON'}</strong><span>${ja ? '子のTX' : 'CHILD TX'}</span></div></div>`;
      caption = ja ? '子のTXは、親のTXで受け取るコインを使います。ブロックに入る順番は、親が先、または親子が同じブロックです。' : 'The child spends coins received in the parent TX. The parent must be in an earlier block, or placed before the child in the same block.';
      break;
    default: return '';
  }
  return `<figure class="tx-explainer concept-${id}" aria-label="${caption}">${body}<figcaption>${caption}</figcaption></figure>`;
}
