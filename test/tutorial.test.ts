import { test } from 'node:test';
import assert from 'node:assert/strict';

import { GACHA_ITEMS, gachaItemById } from '../src/lib/gacha/catalog.ts';
import { diamonds, newGachaState, oddsTable, ownedFor, pull, pullStarter, restoreGacha, STARTER_FLOOR } from '../src/lib/gacha/engine.ts';
import { shouldShowLoginBonus } from '../src/lib/login-bonus.ts';
import { removeOshi } from '../src/lib/oshi-ops.ts';
import { draftDay, draftDaysLeft, endGuide, giftOshiId, guideNext, guideOpen, guideStep, guideSteps, guideWaiting, pauseGuide, register, restartGuide, restoredGuide, setGuide, withSan, type GuideDraft, type GuideStep } from '../src/lib/tutorial.ts';
import type { AppData, Oshi } from '../src/lib/types.ts';

const CHARA = { id: 'ryusei', name: '水ノ都 龍青' };
const NOW = new Date(2026, 11, 29);
const TODAY = '2026-12-29';
const ryusei: Oshi = { id: 'ryusei', name: CHARA.name, colors: ['#1E9BFF'], createdAt: '', photoUri: 'file:///p/r.jpg', cutoutUri: 'file:///p/r.png' };
const mine: Oshi = { id: 'old', name: 'みなと', colors: ['#00FF00'], createdAt: '' };
const first = (): AppData => ({
  version: 1,
  starter: true,
  charaFiles: [ryusei.photoUri!, ryusei.cutoutUri!],
  oshis: [ryusei],
  anniversaries: [{ id: 'ryusei-bday', oshiId: 'ryusei', kind: 'birthday', title: '', date: '2000-07-07', repeatYearly: true }],
  home: { oshiIds: [], props: [] },
  gacha: newGachaState(),
});
const draft: GuideDraft = { oshiId: 'me', dayId: 'day', name: ' ひかり ', photoUri: 'file:///p/m.jpg', widgetPhotoUri: 'file:///w/m.jpg', kind: 'birthday', date: '2004-03-05' };
const withDraft = (d: AppData, dr = draft) => setGuide(d, { draft: dr }, CHARA);
const same = () => 0.999999;

test('はじめての人は 登録 → 紹介 → ガチャ の順に全部通る。戻ると同じ道を逆にたどる', () => {
  let d = first();
  const seen: GuideStep[] = [guideStep(d, CHARA)];
  for (let n = guideNext(d, CHARA, 1); n; n = guideNext(d, CHARA, 1)) {
    d = setGuide(d, { step: n }, CHARA);
    seen.push(n);
  }
  assert.deepEqual(seen, ['greet', 'photo', 'name', 'day', 'home', 'count', 'make', 'tabs', 'widget', 'gift', 'offer']);
  const back: GuideStep[] = [];
  for (let n = guideNext(d, CHARA, -1); n; n = guideNext(d, CHARA, -1)) {
    d = setGuide(d, { step: n }, CHARA);
    back.push(n);
  }
  assert.deepEqual(back, seen.slice(0, -1).reverse());
});

test('登録: 見本の龍青は入れ替わり、記念日とホームの推しとウィジェットが決まる', () => {
  const { data, files } = register(withDraft(first()), draft, CHARA, NOW);
  assert.deepEqual(data.oshis.map((o) => [o.id, o.name, o.photoUri]), [['me', 'ひかり', 'file:///p/m.jpg']]);
  assert.deepEqual([data.homeOshiId, data.widgetOshiId], ['me', 'me']);
  assert.deepEqual(data.anniversaries, [{ id: 'day', oshiId: 'me', kind: 'birthday', title: '誕生日', date: '2004-03-05', repeatYearly: true, dateSetAt: TODAY }]);
  assert.deepEqual(files, ['file:///p/r.jpg', 'file:///p/r.png']);
});

test('登録: もどって直しても推しと記念日は増えず、前の写真だけを消す', () => {
  const one = register(withDraft(first()), draft, CHARA, NOW).data;
  assert.ok(guideSteps(one, CHARA).includes('photo'), '登録したあとも、もどって直せる');
  const again = register(one, draft, CHARA, new Date(2026, 11, 31));
  assert.deepEqual([again.data.oshis, again.data.anniversaries, again.files], [one.oshis, one.anniversaries, []]);
  const fixed = register(one, { ...draft, name: 'あかり', photoUri: 'file:///p/n.jpg', widgetPhotoUri: undefined, kind: 'debut', date: '2020-01-02' }, CHARA, new Date(2026, 11, 31));
  assert.deepEqual(fixed.data.oshis.map((o) => o.name), ['あかり']);
  assert.deepEqual(fixed.data.anniversaries.map((a) => [a.kind, a.date, a.dateSetAt]), [['debut', '2020-01-02', '2026-12-31']]);
  assert.deepEqual(fixed.files, ['file:///p/m.jpg', 'file:///w/m.jpg']);
});

test('登録: 写真なし・記念日なしでもできる。名前がなければ何も変わらない', () => {
  const bare = { ...draft, photoUri: undefined, widgetPhotoUri: undefined, date: undefined };
  const { data } = register(first(), bare, CHARA, NOW);
  assert.deepEqual([data.oshis.length, data.oshis[0].photoUri, data.anniversaries], [1, undefined, []]);
  const d = first();
  assert.equal(register(d, { ...draft, name: '  ' }, CHARA, NOW).data, d);
});

test('登録: 龍青に手を加えた人の龍青は消さず、となりに足す', () => {
  const d: AppData = { ...first(), oshis: [{ ...ryusei, song: { title: '曲' } }] };
  const { data, files } = register(d, draft, CHARA, NOW);
  assert.deepEqual([data.oshis.map((o) => o.id), data.homeOshiId, files], [['ryusei', 'me'], 'me', []]);
});

test('下書きの記念日: 今年のままの誕生日は年齢を出さない。あと何日も数える', () => {
  assert.equal(draftDay({ ...draft, date: '2026-07-07' }, NOW)!.noYear, true);
  assert.equal(draftDay(draft, NOW)!.noYear, undefined);
  assert.equal(draftDay({ ...draft, kind: 'debut', date: '2026-07-07' }, NOW)!.noYear, undefined);
  assert.equal(draftDaysLeft({ ...draft, date: '2004-12-31' }, NOW), 2);
  assert.equal(draftDaysLeft({ ...draft, date: undefined }, NOW), null);
});

test('途中で閉じても続きから。ホームへ戻ると「つづき」、終わると跡が残らない', () => {
  const d = setGuide(withDraft(first()), { step: 'name' }, CHARA);
  const reopened = JSON.parse(JSON.stringify(d)) as AppData;
  assert.deepEqual([guideOpen(reopened), guideStep(reopened, CHARA), reopened.tutorial!.draft!.photoUri], [true, 'name', 'file:///p/m.jpg']);
  const home = pauseGuide(d, CHARA);
  assert.deepEqual([guideOpen(home), guideWaiting(home), guideStep(home, CHARA)], [false, true, 'name']);
  const back = setGuide(home, { open: true }, CHARA);
  assert.deepEqual([guideOpen(back), guideWaiting(back), guideStep(back, CHARA)], [true, false, 'name']);
  const end = endGuide(d);
  assert.deepEqual([guideOpen(end.data), guideWaiting(end.data), end.data.tutorial], [false, false, undefined]);
  assert.deepEqual(end.files, ['file:///p/m.jpg', 'file:///w/m.jpg'], '使わなかった写真は消す');
  assert.deepEqual(endGuide(register(d, draft, CHARA, NOW).data).files, [], '登録した写真は消さない');
});

test('ほかの画面で推しを登録していたら、登録の段をとばして紹介から', () => {
  const d: AppData = { ...setGuide(first(), { step: 'name' }, CHARA), oshis: [mine] };
  assert.equal(guideStep(d, CHARA), 'home');
});

test('案内で登録した推しを消したら、下書きも消えて登録からやり直せる', () => {
  const d = removeOshi(register(withDraft(first()), draft, CHARA, NOW).data, 'me').data;
  assert.equal(d.tutorial!.draft, undefined);
  assert.ok(guideSteps(d, CHARA).includes('photo'));
});

test('ログインボーナスは、案内を開いている間は出ない', () => {
  const d: AppData = { ...first(), login: { total: 1, streak: 1, last: TODAY, owned: [] }, gacha: { ...newGachaState(), loginNotice: { date: TODAY, dia: 100, unseen: true } } };
  assert.equal(shouldShowLoginBonus(d, true), false);
  assert.equal(shouldShowLoginBonus(pauseGuide(d, CHARA), true), true);
  assert.equal(shouldShowLoginBonus(restartGuide(pauseGuide(d, CHARA), CHARA), true), false);
});

test('確定ガチャ: 推しのグッズのSSR以上だけが、画面に出す割合どおりに出る', () => {
  const table = oddsTable(GACHA_ITEMS, STARTER_FLOOR);
  assert.deepEqual(table.map((t) => [t.label, Math.round(t.rate)]), [['SSR', 80], ['UR', 20]]);
  const N = 20000;
  const count: Record<string, number> = {};
  let seed = 7;
  const rng = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < N; i++) {
    const { item } = pullStarter(newGachaState(), { rng, today: TODAY, oshiId: 'me' })!.result;
    count[item.id] = (count[item.id] ?? 0) + 1;
  }
  const shown = table.flatMap((t) => t.items);
  assert.deepEqual(Object.keys(count).sort(), shown.map((x) => x.item.id).sort());
  for (const x of shown) assert.ok(Math.abs((count[x.item.id] / N) * 100 - x.rate) < 1, x.item.id);
});

test('確定ガチャ: 1人1回。チケット・ダイヤ・無料の1回・天井・引いた回数は動かない', () => {
  const s = { ...newGachaState(), pity: 6, total: 6 };
  const r = pullStarter(s, { rng: same, today: TODAY, oshiId: 'me' })!;
  assert.equal(r.result.isNew, true);
  assert.equal(ownedFor(r.state, 'me')[r.result.item.id], 1);
  assert.equal(ownedFor(r.state, 'other')[r.result.item.id], undefined);
  assert.deepEqual([r.state.tickets, diamonds(r.state), r.state.freeDate, r.state.pity, r.state.total], [s.tickets, diamonds(s), undefined, 6, 6]);
  assert.equal(pullStarter(r.state, { today: '2027-12-29', oshiId: 'me' }), null);
  assert.equal(pullStarter(r.state, { today: '2020-01-01', oshiId: 'other' }), null);
});

test('確定ガチャ: もう持っている景品ならかけらになる（前から使っている人）', () => {
  const s = pullStarter(newGachaState(), { rng: same, today: TODAY, oshiId: 'me' })!;
  const r = pullStarter({ ...s.state, starterPull: undefined }, { rng: same, today: TODAY, oshiId: 'me' })!;
  assert.equal(r.result.isNew, false);
  assert.equal(r.state.shards, 40);
  assert.equal(gachaItemById(r.result.item.id)!.rarity, 3);
});

test('確定ガチャ: 復元しても、見直しても、もう1回は引けない', () => {
  const used = pullStarter(newGachaState(), { today: TODAY, oshiId: 'me' })!.state;
  const fresh = newGachaState();
  // 引いたあとに古いバックアップを戻す・引いた記録のあるバックアップを新しい端末に戻す・バックアップの側が進んでいる
  const ahead = (pull({ ...fresh, tickets: 20 }, 10, { today: TODAY, oshiId: 'me' }) as { state: typeof fresh }).state;
  for (const [device, backup] of [[used, fresh], [fresh, used], [used, ahead], [ahead, used]]) {
    const s = restoreGacha(device, JSON.parse(JSON.stringify(backup)))!;
    assert.equal(s.starterPull, TODAY);
    assert.equal(pullStarter(s, { today: '2027-01-01', oshiId: 'me' }), null);
  }
  const d: AppData = { ...first(), oshis: [mine], gacha: used, tutorialDone: true };
  assert.deepEqual(guideSteps(restartGuide(d, CHARA), CHARA), ['home', 'count', 'make', 'tabs', 'widget']);
});

test('確定ガチャの相手: 案内で登録した推し。前から使っている人はホームの推し', () => {
  const d = register(withDraft(first()), draft, CHARA, NOW).data;
  assert.equal(giftOshiId(d, CHARA), 'me');
  assert.equal(giftOshiId(first(), CHARA), 'ryusei');
  assert.equal(giftOshiId({ ...first(), oshis: [ryusei, mine] }, CHARA), 'old');
  assert.equal(giftOshiId({ ...d, tutorial: { ...d.tutorial!, gift: { item: 'badge-gold', oshiId: 'ryusei' } } }, CHARA), 'ryusei');
});

test('龍青のうちに引いた景品は、推しを登録すると推しのものになる', () => {
  const g = pullStarter(newGachaState(), { rng: same, today: TODAY, oshiId: 'ryusei' })!;
  const d = register(withDraft({ ...first(), gacha: g.state }), draft, CHARA, NOW).data;
  assert.equal(ownedFor(d.gacha!, 'me')[g.result.item.id], 1);
  assert.equal(d.gacha!.starterPull, TODAY);
});

test('復元したデータの案内は、開かずに「つづき」になる', () => {
  assert.equal(restoredGuide(undefined), undefined);
  assert.deepEqual(restoredGuide({ step: 'make', open: true }), { step: 'make', open: false });
});

test('龍青は推しを「さん」付けで呼び、敬称の付いた名前には重ねない', () => {
  assert.equal(withSan('星宮ひかり'), '星宮ひかりさん');
  assert.equal(withSan(' みなと '), 'みなとさん');
  for (const n of ['ひかりちゃん', 'みなとくん', 'レイ様', '葵さん']) assert.equal(withSan(n), n);
});
