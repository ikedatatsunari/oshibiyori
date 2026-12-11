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
};

export type AppData = {
  version: 1;
  oshis: Oshi[];
  anniversaries: Anniversary[];
  /** ウィジェットに表示する推し。未設定なら次の記念日が近い推し */
  widgetOshiId?: string;
};

export const KIND_LABELS: Record<AnniversaryKind, string> = {
  birthday: '誕生日',
  debut: 'デビュー記念日',
  'oshi-start': '推し始めた日',
  event: 'イベント',
};
