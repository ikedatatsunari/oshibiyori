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
  createdAt: string;
  /** グループ（箱推し）なら所属メンバーの推しID */
  memberIds?: string[];
  /** 飾り付け（装着中のアイテム） */
  decor?: Decor;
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
  kind: 'item' | 'oshi';
  /** item ならアイテムID、oshi なら推しID */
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

export type WidgetStyle = 'gradient' | 'pastel' | 'light' | 'dark' | 'ryusei';

export type LoginState = {
  /** ログインした日数の合計 */
  total: number;
  /** 連続ログイン日数 */
  streak: number;
  /** 最後にログインした日 YYYY-MM-DD */
  last?: string;
  /** 持っているアイテムID */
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
};

export type AppData = {
  version: 1;
  oshis: Oshi[];
  anniversaries: Anniversary[];
  /** ウィジェットに表示する推し。未設定なら次の記念日が近い推し */
  widgetOshiId?: string;
  logs?: LogEntry[];
  widgetStyle?: WidgetStyle;
  login?: LoginState;
  home?: HomeState;
  /** 月の推し活予算（円） */
  budget?: number;
  /** 初回チュートリアルを見たか */
  tutorialDone?: boolean;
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
