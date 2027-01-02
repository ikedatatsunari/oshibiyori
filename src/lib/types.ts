import type { GachaState } from './gacha/engine.ts';
import type { GuideState } from './tutorial.ts';

export type AnniversaryKind = 'birthday' | 'debut' | 'oshi-start' | 'event';

export type Oshi = {
  id: string;
  name: string;
  /** 推しカラー（#RRGGBB）。1〜5色 */
  colors: string[];
  /** アプリ内表示用の写真（アプリの documents に保存したコピー） */
  photoUri?: string;
  /** ウィジェット用に縮小し App Group に置いた写真 */
  widgetPhotoUri?: string;
  /** 背景を切り抜いた透過PNG（ホームで窓から飛び出す） */
  cutoutUri?: string;
  /** ウィジェット用の切り抜き（App Group） */
  widgetCutoutUri?: string;
  /** 「画像を作る」で作った画像をホームの写真にしたもの（窓いっぱいに表示） */
  heroUri?: string;
  /** 推した日数の表示文（「〇〇を推して」「日目」）。未設定なら既定の文 */
  countText?: { before?: string; after?: string };
  /** 推しの好きなもの（プロフィール） */
  likes?: string[];
  createdAt: string;
  /** グループ（箱推し）なら所属メンバーの推しID */
  memberIds?: string[];
  /** 飾り付け（装着中のアイテム） */
  decor?: Decor;
  links?: OshiLinks;
  song?: ThemeSong;
};

/** 推しのテーマソング。曲そのものは持たず、公式の試聴URLか自分のファイルを使う */
export type ThemeSong = {
  title: string;
  artist?: string;
  artwork?: string;
  /** Apple の試聴音源（30秒） */
  previewUrl?: string;
  /** Apple の曲ページ。iTunes Store で開くには lib/songs の storeLink を使う */
  storeUrl?: string;
  /** 自分で選んだ音声ファイル */
  fileUri?: string;
};

export type Decor = {
  frame?: string;
  background?: string;
  effect?: string;
  /** 旧形式（自由配置の前）。テンプレートの飾りにも使う */
  stickers?: string[];
  /** 自由配置した飾り */
  layers?: Layer[];
};

/** 自由配置の1枚。位置はキャンバスに対する割合（中心座標）、s は基準サイズに対する倍率、r は角度 */
export type Layer = {
  key: string;
  kind: 'item' | 'oshi' | 'cutout' | 'goods';
  /** item ならアイテムID、oshi・cutout なら推しID、goods ならグッズID */
  ref: string;
  x: number;
  y: number;
  s: number;
  r: number;
  /** 推し写真のフレーム */
  frame?: string;
};

export type LogKind = 'live' | 'event' | 'watch' | 'goods' | 'cafe' | 'other';

/** 推し活ログ。金額を入れると出費記録にもなる */
export type LogEntry = {
  id: string;
  oshiIds: string[];
  kind: LogKind;
  title: string;
  /** YYYY-MM-DD */
  date: string;
  memo?: string;
  photoUri?: string;
  /** 円。未入力なら出費に数えない */
  amount?: number;
};

/** 撮って切り抜いたグッズ */
export type GoodsItem = {
  id: string;
  name: string;
  count: number;
  imageUri: string;
  /** 背景を切り抜いた画像か */
  cutout: boolean;
  oshiIds: string[];
  createdAt: string;
};

/** 推しとのストーリーの1話 */
export type StoryChapter = {
  id: string;
  oshiId: string;
  title: string;
  body: string;
  /** YYYY-MM-DD */
  date: string;
  photoUri?: string;
};

/** 推しのSNS・公式サイト */
export type OshiLinks = {
  x?: string;
  youtube?: string;
  instagram?: string;
  tiktok?: string;
  site?: string;
  /** 公式サイト・ブログのRSS（自動で見つけたもの） */
  feed?: string;
  /** YouTube のチャンネルID（自動で見つけたもの） */
  youtubeChannelId?: string;
};

/** 締切つきのやること（チケット申込・FC先行など） */
export type Todo = {
  id: string;
  title: string;
  /** ISO 日時 */
  due: string;
  oshiId?: string;
  done: boolean;
};

export type HomeTheme = {
  /** 背景: 推しカラー / パステル / 夜 / 龍青 */
  bg: 'oshi' | 'pastel' | 'night' | 'ryusei';
  /** templates の FONTS の id */
  font?: string;
  effect: 'none' | 'hearts' | 'sparkle' | 'snow' | 'rain' | 'petals' | 'notes' | 'bubble' | 'uchiwa';
  /** 背景エフェクトに使うエフェクトのアイテム（fx-snow など）。あれば effect の代わりにこれを出す */
  fxItem?: string;
  /** 着せ替えの背景アイテム（bg-pastel など）。あれば bg の代わりにその絵を敷く */
  bgItem?: string;
  /** 推しの後ろのステージのアイテム（stage-carousel など）。なければ、はじめからの白い出窓 */
  stageItem?: string;
  /** 推しの窓のまわりに置くスタンプのアイテムID（4つまで）。なければいつものキラキラ */
  stickers?: string[];
};

export type WidgetStyle = 'gradient' | 'pastel' | 'light' | 'dark' | 'ryusei';

export type LoginState = {
  /** ログインした日数の合計 */
  total: number;
  /** 連続ログイン日数 */
  streak: number;
  /** ログインボーナスの付与率を決める日数（休むと1段だけ下がる。前の版のデータにはない） */
  rateDays?: number;
  /** 最後にログインした日 YYYY-MM-DD */
  last?: string;
  /** 前の版のログインボーナスでもらったアイテムID（いまは増えない。持ち物は lib/items.ts の ownedItemIds で調べる） */
  owned: string[];
};

export type HomeState = {
  /** マイホームの部屋（壁紙）アイテム */
  room?: string;
  /** マイホームに飾る推し（最大3人） */
  oshiIds: string[];
  /** 部屋に置く小物アイテム（旧形式） */
  props: string[];
  /** 自由配置 */
  layers?: Layer[];
  /** 3Dの部屋で表示する */
  view3d?: boolean;
  room3d?: Room3D;
};

/** gacha のときの ref は、ガチャ景品を画像にしたファイルのURI */
export type SlotItem = { kind: 'goods' | 'item' | 'oshi' | 'cutout' | 'gacha'; ref: string };

export type Room3D = {
  wall: string;
  floor: 'wood' | 'white' | 'pink' | 'night';
  /** お部屋アイテムの飾り（room-sakura など。lib/room3d.ts の ROOM_THEMES）。壁か床の色を選び直すと外れる */
  theme?: string;
  /** 置き場所ID → 飾るもの */
  slots: Record<string, SlotItem | undefined>;
};

export type Anniversary = {
  id: string;
  oshiId: string;
  kind: AnniversaryKind;
  title: string;
  /** YYYY-MM-DD（ローカル日付） */
  date: string;
  /** true なら毎年くり返す（誕生日・記念日）。false は単発イベント */
  repeatYearly: boolean;
  /** キリ番（推し始めて100日など）として自動生成された仮の記念日なら、その日数。保存はしない */
  milestone?: number;
  /** 自動生成元の記念日 ID */
  sourceId?: string;
  /** 生まれ年が不明（年齢・周年を出さない） */
  noYear?: boolean;
  /** 追加した日・日付（またはくり返し）を変えた日（YYYY-MM-DD）。記念日ガチャは、この日から7日間は開かない */
  dateSetAt?: string;
};

/** 通知の設定（全体） */
export type NotifySettings = {
  /** 何日前に知らせるか（0 = 当日） */
  days: number[];
  hour: number;
  minute: number;
};

export type AppData = {
  version: 1;
  /** はじめのホームを見本の飾りつけにする人（2026-12-27 からの初回起動で付く）。中身は lib/starter.ts */
  starter?: true;
  /** 龍青に付けた同梱の写真・切り抜きの場所。違う写真になっていれば、自分で差し替えたと分かる */
  charaFiles?: string[];
  /** 開くときに Face ID / パスコードを求める */
  lock?: boolean;
  /** 推し始めた日を 0 日目として数える（オフなら 1 日目） */
  countFromZero?: boolean;
  notify?: NotifySettings;
  oshis: Oshi[];
  anniversaries: Anniversary[];
  /** ウィジェットに表示する推し。未設定なら次の記念日が近い推し */
  widgetOshiId?: string;
  logs?: LogEntry[];
  widgetStyle?: WidgetStyle;
  /** ウィジェットの着せ替えアイテム（wg-cafe など）。あれば widgetStyle の色の代わりにその絵を使う */
  widgetItem?: string;
  login?: LoginState;
  home?: HomeState;
  /** 月の推し活予算（円） */
  budget?: number;
  /** はじめての案内を見たか（途中で閉じた人も true） */
  tutorialDone?: boolean;
  /** 龍青の案内の途中（終わると消える。lib/tutorial.ts） */
  tutorial?: GuideState;
  /** 自分で取り込んだテーマソングを、ホームで自動で流す（初期値オン）。検索した曲は自動では流さない */
  songAutoplay?: boolean;
  goods?: GoodsItem[];
  stories?: StoryChapter[];
  goodsBoard?: Layer[];
  /** ボードから外したグッズのID（外していないグッズは、ボードに自動で並ぶ） */
  goodsOff?: string[];
  /** 痛バの配置 */
  itabag?: Itabag;
  /** 求・譲の募集 */
  trade?: TradeList;
  /** ライブ・イベントの参戦記録と遠征 */
  lives?: Live[];
  /** Plus 加入中か（購入履歴から更新） */
  plus?: boolean;
  /** 加入中の Plus プランで登録できる推しの数（10・20・30。購入履歴から更新、未加入なら undefined） */
  plusOshis?: number;
  /** 無料お試しの使用回数 */
  plusTries?: Partial<Record<'itabag' | 'trade', number>>;
  todos?: Todo[];
  homeTheme?: HomeTheme;
  /** 「画像を作る」を開いたときに選んでおくテンプレート（ガチャの景品のアイテムID） */
  studioTemplate?: string;
  /** ホームの主役の推し */
  homeOshiId?: string;
  /** 推しカードガチャ（無料チケットのみ。有償のランダム排出はしない） */
  gacha?: GachaState;
};

export const LOG_KINDS: Record<LogKind, { label: string; icon: string }> = {
  live: { label: 'ライブ', icon: '🎤' },
  event: { label: 'イベント', icon: '🎪' },
  watch: { label: '視聴', icon: '📺' },
  goods: { label: 'グッズ', icon: '🛍️' },
  cafe: { label: 'コラボ・聖地', icon: '☕' },
  other: { label: 'その他', icon: '✨' },
};

export const KIND_LABELS: Record<AnniversaryKind, string> = {
  birthday: '誕生日',
  debut: 'デビュー記念日',
  'oshi-start': '推し始めた日',
  event: 'イベント',
};

export type Itabag = {
  color: string;
  shape: 'square' | 'heart' | 'round';
  size: 3 | 4 | 5 | 6;
  /** 置き場所ごとのグッズID（空はnull） */
  slots: (string | null)[];
};

export type TradeList = {
  /** 譲：グッズIDと出す数 */
  give: { id: string; n: number }[];
  /** 求：まだ持っていない物（名前と写真） */
  want: { key: string; name: string; imageUri?: string }[];
  note: string;
  title: string;
};

export type Expense = { key: string; label: string; amount: number; payer: string; /** 割る人（空なら全員） */ among: string[] };

export type Live = {
  id: string;
  title: string;
  /** 開演日時 ISO */
  date: string;
  venue: string;
  oshiIds: string[];
  seat?: string;
  /** 自分以外の同行者 */
  companions: string[];
  setlist: string[];
  photoUri?: string;
  memo?: string;
  /** 遠征の予定（時刻と内容） */
  plan: { key: string; time: string; text: string }[];
  /** 持ち物 */
  items: { key: string; text: string; done: boolean }[];
  expenses: Expense[];
};
