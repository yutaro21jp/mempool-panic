import { getLanguage } from './index';

export interface BitcoinNote {
  id: string;
  title: string;
  lead: string;
  paragraphs: string[];
  connection: string;
  steps?: { title: string; body: string }[];
  terms?: { term: string; definition: string }[];
  example?: { headings: string[]; rows: string[][] };
  sources: { label: string; url: string }[];
}

const sources = {
  basics: { label: 'Bitcoin.org · How Bitcoin works', url: 'https://bitcoin.org/en/how-it-works' },
  explorer: { label: 'mempool.space · Live transaction map', url: 'https://mempool.space/' },
  fees: { label: 'Bitcoin Core · Fee and size', url: 'https://github.com/bitcoin/bitcoin/blob/master/doc/policy/mempool-terminology.md' },
  inputs: { label: 'Bitcoin Developer Guide · Transactions', url: 'https://developer.bitcoin.org/devguide/transactions.html#introduction' },
  timing: { label: 'Bitcoin Optech · Feerate estimation', url: 'https://bitcoinops.org/en/blog/waiting-for-confirmation/#feerate-estimation' },
  mempool: { label: 'Bitcoin Core · Mempool', url: 'https://github.com/bitcoin/bitcoin/blob/master/src/txmempool.h' },
  weight: { label: 'BIP 141 · Block weight and vsize', url: 'https://github.com/bitcoin/bips/blob/master/bip-0141.mediawiki' },
  cpfp: { label: 'Bitcoin Optech · Child pays for parent', url: 'https://bitcoinops.org/en/topics/cpfp/' },
};

const en: BitcoinNote[] = [
  {
    id: 'mempool', title: 'What is a mempool?',
    lead: 'When you send bitcoin, your wallet creates signed data saying which coins to spend and where they can go. That data is a Bitcoin transaction. It waits for inclusion in a block to receive its first confirmation.',
    terms: [
      { term: 'Transaction', definition: 'The data that moves bitcoin. It can pay someone else or move coins between your own wallets.' },
      { term: 'Trade', definition: 'Buying or selling bitcoin. “Transaction” here means the Bitcoin data, rather than a trade or an exchange order.' },
    ],
    steps: [
      { title: 'Your wallet sends a transaction', body: 'It creates and signs data specifying which coins to spend and where to send them, then shares it with the network.' },
      { title: 'Nodes check it and keep it waiting', body: 'Nodes are computers that check Bitcoin’s rules. A node holds the unconfirmed transactions it accepts in a temporary store called its mempool.' },
      { title: 'A miner includes it in a block', body: 'Miners choose transactions for a block and compute hashes to find a valid block. When the network accepts that block, its transactions receive a confirmation.' },
    ],
    paragraphs: [
      'The blockchain is the record formed by these linked blocks. A mempool holds transactions that have not yet entered that record. Each node keeps its own mempool, so the contents can differ.',
    ],
    connection: 'Cards are transactions, the card list is a mempool, and the box is a block. Six slots and a six-second queue deadline are arcade rules, rather than real node limits.',
    sources: [sources.basics, sources.inputs, sources.mempool, sources.explorer],
  },
  {
    id: 'fees', title: 'How transaction fees are calculated',
    lead: 'The miner who includes a transaction collects its fee. The fee depends on the transaction’s data size and fee rate, rather than a percentage of the payment amount.',
    paragraphs: [
      'A satoshi, or sat, is one hundred-millionth of a bitcoin: 1 BTC = 100,000,000 sats. Transaction space is measured in virtual bytes, written vB. A rate of 10 sat/vB means paying 10 sats for each vB.',
      'Fee = size × fee rate. A 200 vB transaction at 10 sat/vB costs 2,000 sats. At 40 sat/vB, it costs 8,000 sats. When many transactions compete for space, a higher rate can help a transaction get chosen sooner.',
      'Size also depends on which previously received coins the wallet spends. Combining several receipts adds inputs and data. Sending the same amount can therefore use different amounts of space.',
    ],
    example: { headings: ['Size', 'Rate', 'Fee'], rows: [['200 vB', '10 sat/vB', '2,000 sats'], ['200 vB', '40 sat/vB', '8,000 sats']] },
    connection: 'Card SPACE is transaction size; POINTS are its fee. Divide points by space to find its fee rate. In the game, chasing only the highest rates can leave your waiting pool clogged with other cards.',
    sources: [sources.fees, sources.inputs],
  },
  {
    id: 'space', title: 'Why block space is limited',
    lead: 'Bitcoin’s rules limit the data in each block. A miner cannot put every waiting transaction into one block when the mempool is busy.',
    paragraphs: [
      'The limit is 4,000,000 weight units, equivalent to a budget of about 1,000,000 vB. Weight is a way of counting data. SegWit witness data, including signatures, receives a lower weight than other transaction data.',
      'A block does not have a fixed transaction count. Larger transactions leave room for fewer others. The block header and the miner’s reward transaction also consume space.',
    ],
    connection: 'The game shrinks the budget to 1,000 so you can see the packing choices. A 400-size card uses twice the room of a 200-size card.',
    sources: [sources.weight],
  },
  {
    id: 'time', title: 'Why confirmation times vary',
    lead: 'A transaction receives a confirmation when it enters an accepted block. Bitcoin targets an average interval of about ten minutes between blocks; the interval is not a fixed countdown.',
    paragraphs: [
      'Mining involves repeatedly trying hashes until one meets the required target. Finding one is unpredictable: blocks can arrive close together or after a long gap.',
      'A higher fee rate can help a miner choose your transaction. It cannot make the next block arrive earlier. If a transaction is not selected, it may wait through several blocks. A wallet’s time estimate is not a reservation.',
    ],
    connection: 'The game’s 60 seconds measure a stage. The four-second block recovery and six-second queue deadline create its arcade pace. Real miners cannot choose when they find a valid block. Selecting transactions does not reserve them.',
    sources: [sources.basics, sources.timing],
  },
  {
    id: 'parents', title: 'Transactions can depend on each other',
    lead: 'A transaction can spend coins received in an earlier transaction. If the earlier one is still waiting, the two transactions cannot be selected independently.',
    paragraphs: [
      'The earlier transaction is the parent; the one spending its coins is the child. A miner must include the parent first, or rely on it already being confirmed in an earlier block.',
      'A 200 vB parent paying 200 sats and a 200 vB child paying 7,800 sats together pay 8,000 sats for 400 vB: 20 sat/vB. The child’s fee can make including both attractive. This is child pays for parent, or CPFP.',
    ],
    example: { headings: ['Transaction', 'Size', 'Fee'], rows: [['Parent', '200 vB', '200 sats'], ['Child', '200 vB', '7,800 sats'], ['Together', '400 vB', '8,000 sats']] },
    connection: 'The game uses independent cards. Real block selection also has to account for these dependencies.',
    sources: [sources.cpfp],
  },
];

const ja: BitcoinNote[] = [
  {
    id: 'mempool', title: 'メモリプールとは？',
    lead: 'ビットコインを送ると、ウォレットは「どのコインを使い、どこへいくら移すか」を示すデータを作ります。このデータがトランザクションです。送信後は、ブロックに入って承認されるのを待ちます。',
    terms: [
      { term: 'トランザクション（transaction）', definition: 'ビットコインを移すためのデータです。誰かへの送金だけでなく、自分のウォレット間でコインを移す場合にも作られます。' },
      { term: '「取引」という日本語', definition: 'ビットコインの技術解説では、トランザクションの訳語として使われます。ここでいう「取引」は、取引所でビットコインを買う・売ることや、売買注文を指す言葉ではありません。' },
    ],
    steps: [
      { title: 'ウォレットがトランザクションを送る', body: 'どのコインを、どの宛先に送るかを示すデータを作り、持ち主の署名を付けてネットワークに送ります。' },
      { title: 'ノードが確かめて、一時保存する', body: 'ノードは、トランザクションがビットコインのルールに合うか確かめるコンピューターです。受け入れたトランザクションを一時的に保存する待ち場所が「メモリプール（mempool）」です。' },
      { title: 'マイナーがブロックにまとめる', body: 'マイナーはトランザクションを選んで「ブロック」というまとまりを作り、有効なブロックを見つけるための計算を続けます。ブロックがネットワークに受け入れられると、中のトランザクションに最初の「承認」が付きます。' },
    ],
    paragraphs: [
      'ブロックが順につながった記録が「ブロックチェーン」です。メモリプールは、その記録にまだ入っていないトランザクションを置く場所です。ノードごとに持っているので、世界で一つの共通の待ち行列ではありません。',
    ],
    connection: 'ゲームのカードはトランザクション、カード一覧はメモリプール、箱はブロックです。6つの枠と6秒の待ち時間は、混雑を見ながら遊ぶためのルールです。実際のノードの容量や保存時間を表したものではありません。',
    sources: [sources.basics, sources.inputs, sources.mempool, {label:'mempool.space · 実際のトランザクションを見る', url:'https://mempool.space/ja/'}],
  },
  {
    id: 'fees', title: '送金手数料は、どう決まる？',
    lead: 'ビットコインの送金手数料は、トランザクションをブロックに入れたマイナーが受け取ります。送金額に一定の割合を掛ける方式ではなく、トランザクションデータの大きさと手数料率で決まります。',
    paragraphs: [
      'sats（サトシ）はビットコインの小さな単位で、1 BTC = 100,000,000 satsです。トランザクションデータの大きさには、vB（仮想バイト）という単位を使います。10 sat/vBなら、1 vBにつき10 satsを払うという意味です。',
      '計算は「大きさ × 手数料率」。200 vBのトランザクションなら、10 sat/vBで2,000 sats、40 sat/vBで8,000 satsです。送金が混み合うと、高い手数料率を付けたトランザクションのほうがマイナーに選ばれやすくなります。',
      'トランザクションには、過去に受け取ったどのコインを使うかという情報も含まれます。複数の受取分をまとめて使うとデータが増えるので、同じ送金額でもトランザクションの大きさは変わります。',
    ],
    example: { headings: ['大きさ', '手数料率', '手数料'], rows: [['200 vB', '10 sat/vB', '2,000 sats'], ['200 vB', '40 sat/vB', '8,000 sats']] },
    connection: 'カードの「容量」はトランザクションの大きさ、「得点」は手数料に当たります。得点を容量で割ると手数料率になります。ゲームでは高い率だけを追うと、他のカードが残ってメモリプールが詰まります。',
    sources: [sources.fees, sources.inputs],
  },
  {
    id: 'space', title: 'ブロックに入る量には、上限がある',
    lead: 'ビットコインには、1ブロックに入れられるデータ量の上限があります。送金が混み合っているときは、待っているトランザクションを一度に全部入れることはできません。',
    paragraphs: [
      '上限は4,000,000 weight units。vBでは約1,000,000 vBに相当します。weightはデータ量の数え方で、SegWitの署名などを含む「証人データ」は、他のデータより小さな重みで数えます。',
      '入るトランザクションの件数は決まっていません。大きなトランザクションが多ければ、件数は少なくなります。ブロックの見出しに当たるデータや、マイナーが報酬を受け取るためのトランザクションも、この枠を使います。',
    ],
    connection: 'ゲームでは、組み合わせを考えやすい1,000の枠に縮めています。容量400のカードは、容量200のカードの2倍の場所を使います。',
    sources: [sources.weight],
  },
  {
    id: 'time', title: '送金の待ち時間が一定でない理由',
    lead: 'トランザクションがブロックに入ると、承認が一つ付きます。ブロックが見つかる間隔は平均約10分ですが、10分ごとに必ず見つかるわけではありません。',
    paragraphs: [
      'マイナーは、条件に合う計算結果を探して何度も計算します。いつ見つかるかは予測できず、すぐ次のブロックが見つかることも、長く間が空くこともあります。',
      '手数料率を上げれば選ばれやすくなりますが、次のブロックが見つかる時刻は早められません。選ばれなければ、その次以降のブロックを待ちます。ウォレットに出る待ち時間は、確約された時刻ではなく見積もりです。',
    ],
    connection: 'ゲームの60秒は、ステージの長さです。確定後の4秒の準備と、6秒の待ち時間は、操作の駆け引きを作るために設けています。実際のマイナーはブロックが見つかる時刻を選べません。トランザクションを選ぶだけでは予約にならない点は共通です。',
    sources: [sources.basics, sources.timing],
  },
  {
    id: 'parents', title: 'トランザクションには、親子関係がある',
    lead: 'ビットコインのトランザクションでは、以前のトランザクションで受け取ったコインを使います。その以前のトランザクションがまだ承認されていない場合、二つのトランザクションを別々に扱うことはできません。',
    paragraphs: [
      '先のトランザクションを「親」、そこで受け取るコインを使うトランザクションを「子」と呼びます。子をブロックに入れるには、親が既に承認されているか、同じブロックの中で先に入っている必要があります。',
      '親が200 vBで200 sats、子が200 vBで7,800 satsなら、合わせて400 vB、8,000 sats。手数料率は20 sat/vBです。子に高い手数料を付けて、親と一緒に選ばれやすくする方法をCPFPと呼びます。',
    ],
    example: { headings: ['トランザクション', '大きさ', '手数料'], rows: [['親', '200 vB', '200 sats'], ['子', '200 vB', '7,800 sats'], ['合計', '400 vB', '8,000 sats']] },
    connection: 'ゲームのカードは、それぞれ独立しています。実際のトランザクション選びでは、親子を一緒に入れられるかも考える必要があります。',
    sources: [sources.cpfp],
  },
];

export const bitcoinNotes = (): readonly BitcoinNote[] => getLanguage() === 'ja' ? ja : en;
