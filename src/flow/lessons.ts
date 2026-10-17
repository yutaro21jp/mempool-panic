import type { BitcoinNote } from '../i18n/learning';
import type { RunLanguage } from './copy';

export interface CourierNote extends BitcoinNote {
  explanation: { title: string; paragraphs: string[] };
}

const sources = {
  basics: { label: 'Bitcoin.org · How Bitcoin works', url: 'https://bitcoin.org/en/how-it-works' },
  confirmations: { label: 'Bitcoin.org · Confirmations', url: 'https://bitcoin.org/en/you-need-to-know#unconfirmed-transactions-arent-secure' },
  transactions: { label: 'Bitcoin Developer Guide · Transactions', url: 'https://developer.bitcoin.org/devguide/transactions.html#introduction' },
  mempool: { label: 'Bitcoin Core · Mempool', url: 'https://bitcoincore.org/en/doc/30.0.0/rpc/blockchain/getmempoolinfo/' },
  fees: { label: 'Bitcoin Core · Fees and virtual size', url: 'https://github.com/bitcoin/bitcoin/blob/master/doc/policy/mempool-terminology.md' },
  weight: { label: 'BIP 141 · Block weight and virtual size', url: 'https://github.com/bitcoin/bips/blob/master/bip-0141.mediawiki' },
  parents: { label: 'Bitcoin Optech · Child pays for parent', url: 'https://bitcoinops.org/en/topics/cpfp/' },
};

/** Runner lessons introduce terms before using them, then keep the full
 * explanation and worked examples visible in the reading flow. */
export function courierNotes(language: RunLanguage): CourierNote[] {
  return language === 'ja' ? [
    {
      id: 'mempool', title: 'MEMPOOL（メモリプール）とは？',
      lead: 'ウォレットでビットコインを送ると、送金内容をまとめたデータが作られます。このデータが「トランザクション」、略して「TX」です。いくつものTXをまとめた記録が「ブロック」。そこへ入るまでの待ち場所が、メモリプールです。',
      paragraphs: ['送金履歴に「未承認」と表示されるのは、TXがまだブロックに入っていない状態です。送信することと、ブロックに記録されることは、別の段階です。', 'ブロックが順につながった記録を「ブロックチェーン」と呼びます。メモリプールで待っていたTXがブロックに入ると、ブロックチェーンの一部として記録されます。'],
      connection: '青い封筒がTXだよ。拾って運んでいる間も、まだ待機中。右のオレンジのブロックに届けると、そのブロックの記録に入るんだ。',
      terms: [
        { term: 'トランザクション（transaction／TX）', definition: 'ビットコインを移す内容を記したデータです。誰かへの送金だけでなく、自分のウォレット間で移す場合にも作られます。' },
        { term: '取引', definition: '技術解説ではトランザクションの訳として使うことがあります。ここでいうTXは、取引所での売買注文とは別です。' },
      ],
      explanation: { title: '送ったTXは、どこで待つ？', paragraphs: [
        'MEMPOOLは「メモリプール」と読みます。ノードは、ビットコインのルールに合うかを確かめるコンピューターです。それぞれのノードが、受け入れた未承認のTXをメモリプールに一時保存します。世界で一つの共通の待ち行列ではなく、内容が異なることもあります。',
        'マイナーは、待っているTXからブロックに入れるものを選び、有効なブロックを見つけるための計算を続けます。そのブロックをノードが確かめて受け入れると、中のTXに最初の承認が付きます。選ばれなかったTXは、引き続きブロックに入るのを待ちます。',
        'TXの件数や合計データ量は、新しいTXの到着やブロックへの取り込みで変わります。ゲームの足場の長さは待ち場所のイメージで、実際の承認までの時間を測るものではありません。',
        'UTXOは、受け取ったビットコインのうち、まだ使っていない分を表すデータです。新しいTXはこれを使い、新しい受け取り分を作ります。UTXOはメモリプールのような待ち場所の名前ではありません。',
      ] },
      sources: [sources.basics, sources.mempool, sources.transactions],
    },
    {
      id: 'confirmations', title: '「承認される」と、何が変わる？',
      lead: 'TXがブロックに入り、そのブロックがネットワークに受け入れられると「1承認」です。その後ろに次のブロックがつながると、同じTXが「2承認」になります。',
      paragraphs: ['例えば、あなたのTXが入ったブロックの後ろに二つのブロックがつながると、承認数は3です。TXが三つのブロックへコピーされたのではなく、最初のブロックの上に記録が積み重なっています。', '過去のTXを変えるには、そのTXが入ったブロックだけでなく、後ろにつながるブロックも作り直す計算が必要になります。後ろのブロックが増えるほど変更が難しくなるので、受け取り側は承認数を確認して入金を判断します。'],
      connection: '一度届けたTXは、そのブロックに残るよ。次のブロックに運び直す必要はないんだ。ゲームの得点になるのも、最初に届けたときだけ。',
      explanation: { title: '承認数は、何を数えている？', paragraphs: [
        'TXを含むブロックを1として、その後ろにつながったブロックを足した数です。送金し直した回数や、誰かが承認ボタンを押した人数ではありません。',
        '承認が増えても、変更が絶対に不可能になるわけではありません。別のブロックのつながりが採用され、以前のブロックが外れることがあります。承認数は、記録がどれだけ深く積み重なったかを示します。',
      ] },
      sources: [sources.confirmations, sources.basics],
    },
    {
      id: 'fees', title: '手数料を払うと、早く入れる？',
      lead: '混雑しているときは、データの大きさあたりの手数料が高いTXほど、ブロックに選ばれやすくなります。この「大きさあたりの手数料」が、手数料率です。',
      paragraphs: ['手数料を受け取るのは、TXをブロックに入れたマイナーです。マイナーは、TXを選び、新しいブロックを作るための計算をする人や事業者のことです。', '手数料率を高くしても、次のブロックに必ず入れるわけではありません。送るBTCの金額が大きい順に選ばれるわけでもありません。'],
      connection: 'ゲームのSCOREは、届けたTXとボーナスの点数だよ。手数料とは別なんだ。封筒の»・«も、ぼくの走る速さを変える印で、手数料率の印ではないよ。',
      example: { headings: ['データの大きさ', '手数料率', '手数料'], rows: [['200 vB', '10 sat/vB', '2,000 sats'], ['200 vB', '40 sat/vB', '8,000 sats']] },
      explanation: { title: '手数料を計算してみる', paragraphs: [
        'sats（サトシ）はビットコインの小さな単位です。1 BTC = 100,000,000 sats。vB（仮想バイト）は、TXのデータの大きさを表す単位です。10 sat/vBなら、1 vBあたり10 satsを払うという意味です。',
        '手数料 = 仮想サイズ × 手数料率。200 vBなら、10 sat/vBで2,000 sats、40 sat/vBで8,000 satsです。これは計算例で、今の推奨手数料ではありません。',
        'TXの中では、使うコインの合計（入力）から、宛先や自分のお釣りに渡す合計（出力）を引いた分が手数料になります。過去の受け取り分をいくつもまとめて使うとデータが増えるため、同じ送金額でもサイズは変わります。',
      ] },
      sources: [sources.fees, sources.transactions],
    },
    {
      id: 'space', title: '全部のTXを、一度に入れられない？',
      lead: '一つのブロックに入るデータ量には上限があります。混雑して入りきらなかったTXは、メモリプールで次の機会を待ちます。',
      paragraphs: ['TXは、どれも同じ大きさではありません。大きなTXが多いと、同じブロックに入る件数は少なくなります。ここでいう大きさは、送るBTCの金額ではなくデータ量です。', 'TXには、過去に受け取ったどのコインを使うか、といった情報も入ります。複数の受け取り分をまとめて使うと、その情報が増えます。そのため、少額の送金でもデータが大きくなることがあります。'],
      connection: '＋と−の封筒は、データの大きさが違うTXを表しているよ。体の大きさで拾いやすさが変わるのは、このゲームの仕掛けなんだ。',
      explanation: { title: 'ブロックの容量と、TXの大きさ', paragraphs: [
        '実際の上限は4,000,000 weight units（WU）です。WUはデータの重みを数える単位で、vBに換算すると約1,000,000 vB分の枠に相当します。ブロックの見出しや、マイナーの報酬を記すTXもこの枠を使います。',
        '署名などを含む一部のデータを軽く数える仕組みがあるため、単純なファイルのバイト数とは異なります。ブロックに入るTXの件数そのものには、固定の上限はありません。',
        'ゲームの配送目標である3件・5件・8件は、遊びやすさのための数字です。実際のブロック容量を表してはいません。',
      ] },
      sources: [sources.weight],
    },
    {
      id: 'time', title: '送ってから、どれくらい待つ？',
      lead: 'ビットコインのブロックは、平均すると約10分間隔で見つかります。ただし、次のブロックが見つかる時刻は決まっていません。',
      paragraphs: ['次のブロックが見つかっても、自分のTXが選ばれなければ、さらに待ちます。ウォレットに出る「あと何分」は、混み具合などをもとにした見積もりです。', '図では、あるブロックの3分後に次が見つかり、その後は14分空いています。最初の3分で自分のTXが選ばれなければ、次の機会まで待つことになります。ブロックの間隔と、TXが選ばれる順番の両方が待ち時間に関わります。'],
      connection: '»・«の封筒は、ぼくの走る速さを変えるよ。現実の手数料率が変えるのはTXの選ばれやすさで、次のブロックが見つかる時刻ではないんだ。',
      explanation: { title: 'なぜ時間がばらつく？', paragraphs: [
        'マイナーは、条件に合う計算結果を探して何度も計算します。いつ見つかるかは予測できず、続けて見つかることも、長く間が空くこともあります。',
        '待ち時間には、「次のブロックが見つかるまで」と「自分のTXが選ばれるまで」の両方が関わります。手数料率は後者に影響しますが、指定時刻に入る予約ではありません。',
      ] },
      sources: [sources.confirmations, sources.basics],
    },
    {
      id: 'parents', title: '受け取ったBTCを、すぐ次の人へ送ると？',
      lead: '受け取ったビットコインを、別の人へ送ったとします。最初の受け取りがまだブロックに入っていなければ、次の送金は、その受け取りと一緒か後にブロックへ入る必要があります。',
      paragraphs: ['このつながりを「親子関係」と呼びます。先の受け取りが親のTX、その分を使う次の送金が子のTXです。子だけを先にブロックへ入れることはできません。', '先の受け取りが記録されていないのに、そのコインを使う送金だけを記録することはできないためです。親のTXが先に入るか、親と子を同じブロックに並べて入れる必要があります。'],
      connection: 'このゲームの封筒は、それぞれ独立しているよ。実際のTXには、先のTXを待たないとブロックに入れないものもあるんだ。',
      example: { headings: ['TX', '大きさ', '手数料'], rows: [['親', '200 vB', '200 sats'], ['子', '200 vB', '7,800 sats'], ['合計', '400 vB', '8,000 sats']] },
      explanation: { title: '親子を一緒にブロックへ入れる', paragraphs: [
        '親がすでに承認されていれば、子を後のブロックに入れられます。親が未承認なら、同じブロックの中で親を先、子を後に並べて入れることもできます。',
        '子に高い手数料を付けて、親とまとめて選ばれやすくする方法をCPFPと呼びます。下の計算例では、2件合わせて8,000 sats ÷ 400 vB = 20 sat/vBです。必ず選ばれるという保証ではありません。',
      ] },
      sources: [sources.parents, sources.transactions],
    },
  ] : [
    {
      id: 'mempool', title: 'What is a mempool?',
      lead: 'When you send bitcoin from a wallet, it creates data describing the payment. That data is a transaction, or TX. A block is a batch of recorded TXs. A mempool is where TXs wait before entering a block.',
      paragraphs: ['If your wallet labels a payment “unconfirmed,” its TX has not entered a block yet. Broadcasting a TX and recording it in a block are two separate steps.', 'Blocks link together to form the blockchain. When a waiting TX enters a block, it becomes part of that record.'],
      connection: 'The blue envelopes are TXs. Even after I pick them up, they are still waiting. Delivering them to the orange block adds them to its record.',
      terms: [
        { term: 'Transaction / TX', definition: 'Data that moves bitcoin. It can pay someone else or move coins between your own wallets.' },
        { term: 'Trade', definition: 'Buying or selling bitcoin. A TX here means Bitcoin payment data, rather than an exchange order.' },
      ],
      explanation: { title: 'Where does a sent TX wait?', paragraphs: [
        'A node is a computer that checks Bitcoin’s rules. Each node temporarily stores the unconfirmed TXs it accepts in its own mempool. Their contents can differ; there is no single worldwide queue.',
        'Miners choose waiting TXs and perform the calculations needed to find a valid block. Nodes check that block before accepting it. Its TXs then receive their first confirmation; TXs that were not chosen keep waiting for inclusion.',
        'The number and total size of waiting TXs change as TXs arrive or enter blocks. Our long platforms suggest a waiting area; their length does not measure real confirmation time.',
        'UTXOs represent bitcoin received but not yet spent. A new TX spends earlier outputs and creates new ones. UTXO is not another name for a waiting place like a mempool.',
      ] },
      sources: [sources.basics, sources.mempool, sources.transactions],
    },
    {
      id: 'confirmations', title: 'What changes when a TX is confirmed?',
      lead: 'A TX gets its first confirmation when it enters a block accepted by the network. When another block is built on top, that same TX has two confirmations.',
      paragraphs: ['If two more blocks follow the block containing your TX, it has three confirmations. The TX was not copied into three blocks; later blocks have been built on top of its original block.', 'Changing an earlier TX requires redoing the work for its block and all the blocks after it. More following blocks make that change harder, which is why recipients use the confirmation count when accepting a payment.'],
      connection: 'A delivered TX stays in its block. I do not need to carry it to each new block. It only scores on its first delivery.',
      explanation: { title: 'What does the confirmation count measure?', paragraphs: [
        'Count the block containing the TX as one, then add one for each later block built on top. This does not count repeat payments or people pressing an approval button.',
        'More confirmations do not make a change impossible. The network can adopt a competing chain of blocks that replaces earlier blocks. Confirmations show how deeply a TX’s block is buried.',
      ] },
      sources: [sources.confirmations, sources.basics],
    },
    {
      id: 'fees', title: 'Can a higher fee help a TX get in sooner?',
      lead: 'When block space is busy, TXs offering more fee per unit of data are usually more attractive to miners. That fee per unit of data is the fee rate.',
      paragraphs: ['A miner chooses TXs and performs the calculations needed to find a new block. The miner who includes a TX collects its fee.', 'A higher fee rate does not guarantee the next block. Sending a larger amount of bitcoin does not put a TX first in line.'],
      connection: 'Our SCORE counts delivered TXs plus bonuses. It is separate from fees. The » and « envelopes change my running speed; they do not show the fee rate.',
      example: { headings: ['Data size', 'Fee rate', 'Fee'], rows: [['200 vB', '10 sat/vB', '2,000 sats'], ['200 vB', '40 sat/vB', '8,000 sats']] },
      explanation: { title: 'Calculating a fee', paragraphs: [
        'A satoshi, or sat, is a small unit of bitcoin: 1 BTC = 100,000,000 sats. Virtual bytes, written vB, measure TX data size. A rate of 10 sat/vB means paying 10 sats per vB.',
        'Fee = virtual size × fee rate. A 200 vB TX costs 2,000 sats at 10 sat/vB, or 8,000 sats at 40 sat/vB. These are examples, not current fee recommendations.',
        'Inside a TX, the fee is the total coins spent as inputs minus the total assigned to outputs, including your change. Spending many earlier receipts adds data, so the same payment amount can have different TX sizes.',
      ] },
      sources: [sources.fees, sources.transactions],
    },
    {
      id: 'space', title: 'Why can’t every waiting TX fit at once?',
      lead: 'Each block has a data limit. When there is too much waiting data to fit, some TXs stay in the mempool for another chance.',
      paragraphs: ['TXs are not all the same size. Larger TXs leave room for fewer others in the same block. Size here means data, rather than the amount of bitcoin being sent.', 'A TX includes information about the earlier coins being spent. Combining several earlier receipts adds more of that information. Even a small payment can therefore have a large data size.'],
      connection: 'The + and − envelopes stand for TXs with different data sizes. Changing my body size is our game’s way of making that difference something you can play with.',
      explanation: { title: 'Block space and TX size', paragraphs: [
        'The actual limit is 4,000,000 weight units, or WU, equivalent to a budget of about 1,000,000 vB. The block header and the miner’s reward TX also use space.',
        'Some data, including signatures, receives a lower weight. This differs from simply counting file bytes. There is no fixed transaction-count limit.',
        'Our delivery targets of 3, 5 or 8 TXs are game goals, rather than Bitcoin block limits.',
      ] },
      sources: [sources.weight],
    },
    {
      id: 'time', title: 'How long does a TX have to wait?',
      lead: 'Bitcoin blocks are found about ten minutes apart on average. The next block does not have a scheduled arrival time.',
      paragraphs: ['Even when a block is found, your TX may not be chosen and might wait for a later one. A wallet’s “minutes remaining” is an estimate based on congestion and other factors.', 'In the diagram, one block arrives after three minutes and the next takes another fourteen. If your TX misses the first, it waits for another chance. Both the gaps between blocks and the selection of TXs affect the wait.'],
      connection: 'The » and « envelopes change my running speed. In Bitcoin, a higher fee rate can help a TX be chosen; it does not make the next block arrive earlier.',
      explanation: { title: 'Why does the timing vary?', paragraphs: [
        'Miners repeatedly try calculations until a result meets the required target. When one will succeed is unpredictable: blocks can arrive close together or after a long gap.',
        'Waiting depends both on the next block being found and on your TX being chosen. Fee rate affects selection; it does not reserve a time.',
      ] },
      sources: [sources.confirmations, sources.basics],
    },
    {
      id: 'parents', title: 'What if you send bitcoin you just received?',
      lead: 'Suppose you receive bitcoin and send those coins to someone else. If the incoming TX is still waiting, your outgoing TX needs it to enter a block first, or enter the same block with it.',
      paragraphs: ['The incoming TX is the parent; the outgoing TX spending its coins is the child. The child cannot be included before its parent.', 'The record cannot show those coins being spent without first recording where they came from. The parent must enter an earlier block, or appear before the child in the same block.'],
      connection: 'Our game’s envelopes are independent. Real TXs can rely on earlier TXs before they can enter a block.',
      example: { headings: ['TX', 'Size', 'Fee'], rows: [['Parent', '200 vB', '200 sats'], ['Child', '200 vB', '7,800 sats'], ['Together', '400 vB', '8,000 sats']] },
      explanation: { title: 'Including parent and child in one block', paragraphs: [
        'If the parent is already confirmed, the child can enter a later block. Otherwise, both can enter the same block, with the parent placed before the child.',
        'A high-fee child can make including both attractive to a miner. This is child pays for parent, or CPFP. In the example below, together they offer 8,000 sats ÷ 400 vB = 20 sat/vB. Inclusion is still not guaranteed.',
      ] },
      sources: [sources.parents, sources.transactions],
    },
  ];
}
