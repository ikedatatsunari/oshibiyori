// 龍青の案内（はじめての登録 → 機能紹介 → SSR確定ガチャ）の進み具合。画面から切り離した決まりごと（node --test で確認）
//
// ・進み具合は data.tutorial に残す。途中でアプリを閉じても、開き直したところから続けられる
// ・登録は、記念日の段を終えたときに1回で行う（それまでは下書き）。もう一度行っても、同じ推し・同じ記念日を直すだけで増えない
// ・確定ガチャが1人1回かどうかは gacha.starterPull で見る（lib/gacha/engine.ts の pullStarter）。案内を何度見直しても増えない
import { daysUntil, formatYMD } from './dates.ts';
import { charaTouched, onlyChara, swapChara } from './starter.ts';
import { KIND_LABELS, type Anniversary, type AppData, type Oshi } from './types.ts';

const REGISTER = ['greet', 'photo', 'name', 'day'] as const;
const TOUR = ['home', 'count', 'make', 'tabs', 'widget'] as const;
const GIFT = ['gift', 'offer'] as const;

export type GuideStep = (typeof REGISTER | typeof TOUR | typeof GIFT)[number];
export type GuideKind = 'birthday' | 'oshi-start' | 'debut';

/** 登録の下書き。写真は選んだときに端末へ保存し、その場所を持つ */
export type GuideDraft = {
  oshiId: string;
  dayId: string;
  name: string;
  photoUri?: string;
  widgetPhotoUri?: string;
  kind: GuideKind;
  /** YYYY-MM-DD。なければ記念日はあとで */
  date?: string;
};

export type GuideState = {
  step: GuideStep;
  /** 案内を開いている（あとで続けるときは false。ホームに「つづき」が出る） */
  open: boolean;
  draft?: GuideDraft;
  /** 確定ガチャで当てた景品と、その推し */
  gift?: { item: string; oshiId: string };
};

type Chara = { id: string; name: string };

/** 推しの色を決めるまでの色（登録画面と同じ） */
const DEFAULT_COLOR = '#FF6FA5';

export const CHAPTERS: { label: string; steps: readonly GuideStep[] }[] = [
  { label: '登録', steps: REGISTER },
  { label: '紹介', steps: TOUR },
  { label: 'ガチャ', steps: GIFT },
];

/** この人に見せる段。自分の推しがもういる人には登録を、確定ガチャをもう引いた人にはガチャを出さない */
export function guideSteps(d: AppData, chara: Chara): GuideStep[] {
  const t = d.tutorial;
  const registered = !!t?.draft && d.oshis.some((o) => o.id === t.draft!.oshiId);
  const mine = d.oshis.some((o) => o.id !== chara.id);
  const gift = !d.gacha?.starterPull || !!t?.gift;
  return [...(registered || !mine ? REGISTER : []), ...TOUR, ...(gift ? GIFT : [])];
}

/** いまの段。残した段がもう要らなくなっていれば（ほかの画面で登録したなど）、出せる段の始めから */
export function guideStep(d: AppData, chara: Chara): GuideStep {
  const steps = guideSteps(d, chara);
  const at = d.tutorial?.step;
  return at && steps.includes(at) ? at : steps[0];
}

/** となりの段。なければ undefined */
export function guideNext(d: AppData, chara: Chara, by: 1 | -1): GuideStep | undefined {
  const steps = guideSteps(d, chara);
  return steps[steps.indexOf(guideStep(d, chara)) + by];
}

/** 案内を出しているか（はじめて開いた人と、開き直した人） */
export function guideOpen(d: Pick<AppData, 'tutorial' | 'tutorialDone'>): boolean {
  return !d.tutorialDone || !!d.tutorial?.open;
}

/** ホームに「つづき」を出すか */
export function guideWaiting(d: Pick<AppData, 'tutorial' | 'tutorialDone'>): boolean {
  return !guideOpen(d) && !!d.tutorial;
}

export function setGuide(d: AppData, patch: Partial<GuideState>, chara: Chara): AppData {
  return { ...d, tutorial: { step: guideStep(d, chara), open: true, ...d.tutorial, ...patch } };
}

/** 案内をはじめから開く（設定の「使い方」）。途中の下書きは残す */
export function restartGuide(d: AppData, chara: Chara): AppData {
  return setGuide(d, { step: guideSteps(d, chara)[0], open: true }, chara);
}

/** いったん閉じて、あとで続ける */
export function pauseGuide(d: AppData, chara: Chara): AppData {
  return { ...setGuide(d, { open: false }, chara), tutorialDone: true };
}

/** 終わり。使わなかった下書きの写真を files に返す */
export function endGuide(d: AppData): { data: AppData; files: string[] } {
  const dr = d.tutorial?.draft;
  const used = new Set(d.oshis.flatMap((o) => [o.photoUri, o.widgetPhotoUri]));
  const files = [dr?.photoUri, dr?.widgetPhotoUri].filter((u): u is string => !!u && !used.has(u));
  return { data: { ...d, tutorialDone: true, tutorial: undefined }, files };
}

/** 復元したデータの案内。復元のすぐあとに開かないよう、途中なら「つづき」にする */
export function restoredGuide(t: GuideState | undefined): GuideState | undefined {
  return t && { ...t, open: false };
}

/** 下書きの記念日。誕生日の年を今年のままにした人は「生まれ年がわからない」とみなし、年齢を出さない */
export function draftDay(dr: GuideDraft, now: Date): Anniversary | undefined {
  if (!dr.date) return undefined;
  return {
    id: dr.dayId,
    oshiId: dr.oshiId,
    kind: dr.kind,
    title: KIND_LABELS[dr.kind],
    date: dr.date,
    repeatYearly: true,
    ...(dr.kind === 'birthday' && dr.date.slice(0, 4) === String(now.getFullYear()) ? { noYear: true } : {}),
  };
}

/** 下書きの記念日まであと何日か */
export function draftDaysLeft(dr: GuideDraft, now: Date): number | null {
  const day = draftDay(dr, now);
  return day ? daysUntil(day, now) : null;
}

/**
 * 下書きの推しと記念日を登録する。名前がなければ何もしない。
 * ・はじめて：龍青が見本のままなら入れ替える（lib/starter.ts の swapChara）。龍青に手を加えていれば消さず、となりに足す
 * ・もどって直したとき：同じ推し・同じ記念日を書き直す
 * files は、書き終えてから消してよい前の写真
 */
export function register(d: AppData, dr: GuideDraft, chara: Chara, now: Date): { data: AppData; files: string[] } {
  const name = dr.name.trim();
  if (!name) return { data: d, files: [] };
  const prev = d.oshis.find((o) => o.id === dr.oshiId);
  const oshi: Oshi = { ...(prev ?? { colors: [DEFAULT_COLOR], createdAt: now.toISOString() }), id: dr.oshiId, name, photoUri: dr.photoUri, widgetPhotoUri: dr.widgetPhotoUri };
  let data: AppData;
  let files: string[] = [];
  if (prev) {
    files = [prev.photoUri, prev.widgetPhotoUri].filter((u): u is string => !!u && u !== dr.photoUri && u !== dr.widgetPhotoUri);
    data = { ...d, oshis: d.oshis.map((o) => (o.id === oshi.id ? oshi : o)) };
  } else if (onlyChara(d, chara.id) && !charaTouched(d, chara)) {
    ({ data, files } = swapChara(d, oshi, chara.id));
  } else {
    data = { ...d, oshis: [...d.oshis, oshi], homeOshiId: oshi.id };
  }
  const day = draftDay(dr, now);
  const old = data.anniversaries.find((a) => a.id === dr.dayId);
  const others = data.anniversaries.filter((a) => a.id !== dr.dayId);
  // 追加・日付を変えた日を残す（記念日ガチャは7日間開かない。store の saveAnniversary と同じ）
  const dateSetAt = day && old?.date === day.date ? old.dateSetAt : formatYMD(now);
  return { data: { ...data, anniversaries: day ? [...others, { ...day, dateSetAt }] : others, widgetOshiId: oshi.id }, files };
}

/** 確定ガチャの景品を持たせる推し：案内で登録した推し → ホームの推し → 自分の推し → 龍青 */
export function giftOshiId(d: AppData, chara: Chara): string {
  const has = (id?: string) => !!id && d.oshis.some((o) => o.id === id);
  if (d.tutorial?.gift) return d.tutorial.gift.oshiId;
  if (has(d.tutorial?.draft?.oshiId)) return d.tutorial!.draft!.oshiId;
  if (d.homeOshiId !== chara.id && has(d.homeOshiId)) return d.homeOshiId!;
  return d.oshis.find((o) => o.id !== chara.id)?.id ?? chara.id;
}

/** 龍青が推しを呼ぶときの名前。もう敬称の付いた名前には「さん」を重ねない */
export const withSan = (name: string) => (/(さん|ちゃん|くん|君|さま|様|たん|先生|先輩)$/.test(name.trim()) ? name.trim() : `${name.trim()}さん`);
