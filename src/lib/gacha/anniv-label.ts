// 記念日ガチャのカードに出す「どの記念日か」の文字（画面から切り離した計算。node --test で確認）

type Ann = { oshiId: string; kind: string; title: string; date: string; repeatYearly: boolean; noYear?: boolean; milestone?: number };

/** 優先する記念日の種類（推し始めた日 → デビュー → そのほか） */
const ORDER: Record<string, number> = { 'oshi-start': 0, debut: 1, event: 2 };

const isLeap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

/** その年の記念日の月日。2/29 の記念日は、うるう年でない年は 2/28（記念日ガチャが開く日と同じ） */
function mdIn(date: string, year: number): string {
  const md = date.slice(5);
  return md === '02-29' && !isLeap(year) ? '02-28' : md;
}

function yearly(anns: Ann[], oshiId: string | undefined): Ann[] {
  return anns.filter((a) => a.oshiId === oshiId && a.kind !== 'birthday' && a.repeatYearly && !a.milestone && /^\d{4}-\d{2}-\d{2}$/.test(a.date));
}

const byOrder = (list: Ann[]) => [...list].sort((x, y) => (ORDER[x.kind] ?? 9) - (ORDER[y.kind] ?? 9));

/**
 * 記念日ガチャを引く日（today）のカードの文字を作る。当てたときにこの文字をカードに残す。
 * 今日がいずれかの記念日ならそれを、なければ優先順で1つ。年がわかれば「◯周年」を足す（直近に迎えた回数）。
 * 例: 「推し始めた日 3周年」。記念日がなければ undefined
 */
export function annivLabel(anns: Ann[], oshiId: string | undefined, today: string): string | undefined {
  const list = yearly(anns, oshiId);
  if (!list.length) return undefined;
  const y = Number(today.slice(0, 4));
  const md = today.slice(5);
  const a = list.find((x) => mdIn(x.date, y) === md) ?? byOrder(list)[0];
  if (a.noYear) return a.title;
  const years = y - Number(a.date.slice(0, 4)) - (md < mdIn(a.date, y) ? 1 : 0);
  return years > 0 ? `${a.title} ${years}周年` : a.title;
}

/**
 * 持っている記念日ガチャのカードに出す文字。当てたときに残した文字（saved）があればいつもそれ。
 * 残していない前の版のカードは、見る日で変わらないよう、優先順の記念日の名前だけ（◯周年は付けない）
 */
export function annivCardLabel(saved: Record<string, string> | undefined, anns: Ann[], oshiId: string | undefined): string | undefined {
  const s = oshiId ? saved?.[oshiId] : undefined;
  if (typeof s === 'string' && s) return s;
  return byOrder(yearly(anns, oshiId))[0]?.title;
}
