// 記念日ガチャのカードに出す「どの記念日か」の文字（画面から切り離した計算。node --test で確認）

type Ann = { oshiId: string; kind: string; title: string; date: string; repeatYearly: boolean; noYear?: boolean; milestone?: number };

/** 優先する記念日の種類（推し始めた日 → デビュー → そのほか） */
const ORDER: Record<string, number> = { 'oshi-start': 0, debut: 1, event: 2 };

/**
 * その推しの誕生日以外の毎年の記念日から、カードに出す文字を作る。
 * 今日がいずれかの記念日ならそれを、なければ優先順で1つ。年がわかれば「◯周年」を足す（直近に迎えた回数）。
 * 例: 「推し始めた日 3周年」。記念日がなければ undefined
 */
export function annivLabel(anns: Ann[], oshiId: string | undefined, today: string): string | undefined {
  const list = anns.filter((a) => a.oshiId === oshiId && a.kind !== 'birthday' && a.repeatYearly && !a.milestone && /^\d{4}-\d{2}-\d{2}$/.test(a.date));
  if (!list.length) return undefined;
  const md = today.slice(5);
  const a = list.find((x) => x.date.slice(5) === md) ?? [...list].sort((x, y) => (ORDER[x.kind] ?? 9) - (ORDER[y.kind] ?? 9))[0];
  if (a.noYear) return a.title;
  const years = Number(today.slice(0, 4)) - Number(a.date.slice(0, 4)) - (md < a.date.slice(5) ? 1 : 0);
  return years > 0 ? `${a.title} ${years}周年` : a.title;
}
