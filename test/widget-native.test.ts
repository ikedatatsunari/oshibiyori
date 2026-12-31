// iPhone に渡すウィジェットの中身に null が入ると、保存する所（UserDefaults）でアプリごと落ちる（ビルド40が起動で落ちた。2026-12-31）。
// 本物の OshiWidget.tsx と widget-sync.ts を読み込み、部品だけ代わりの物にして、iPhone に渡る値を全部見る
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import ts from 'typescript';

import type { AppData } from '../src/lib/types.ts';

type Native = { initial: unknown; timelines: unknown[]; place: (name: string) => Promise<string | null> };
const native: Native = { initial: undefined, timelines: [], place: async (name) => `file:///group/${name}` };
(globalThis as Record<string, unknown>).__native = native;

const STUBS: Record<string, string> = {
  'expo-widgets': `export const createWidget = (_n, _l, initial) => { __native.initial = initial; return { updateTimeline: (e) => __native.timelines.push(e.map((x) => ({ timestamp: x.date.getTime(), props: x.props }))) }; };`,
  '@expo/ui/swift-ui': ['AccessoryWidgetBackground', 'HStack', 'Image', 'Spacer', 'Text', 'VStack', 'ZStack'].map((n) => `export const ${n} = null;`).join(''),
  '@expo/ui/swift-ui/modifiers': 'aspectRatio clipShape clipped containerBackground font foregroundStyle frame lineLimit minimumScaleFactor offset opacity padding resizable rotationEffect'.split(' ').map((n) => `export const ${n} = null;`).join(''),
  'react-native': `export const Dimensions = { get: () => ({ width: 390, height: 844 }) };`,
  'react/jsx-runtime': 'export const jsx = null, jsxs = null, Fragment = null;',
  './photos': 'export const placeWidgetSkin = (name) => __native.place(name);',
  './chara': `export const CHARA = { theme: { bg: ['#000000', '#111111'], text: '#FFFFFF' } };`,
  './widget-skin-images': 'export const WIDGET_SKIN_IMAGES = new Proxy({}, { get: () => ({ s: 1, m: 2 }) });',
};
registerHooks({
  resolve(spec, ctx, next) {
    if (spec in STUBS && ctx.parentURL?.includes('/src/')) return { url: `stub:${spec}`, shortCircuit: true };
    if (spec.startsWith('.') && ctx.parentURL?.includes('/src/') && !/\.\w+$/.test(spec)) return next(spec + (spec.endsWith('OshiWidget') ? '.tsx' : '.ts'), ctx);
    return next(spec, ctx);
  },
  load(url, ctx, next) {
    if (url.startsWith('stub:')) return { format: 'module', source: STUBS[url.slice(5)], shortCircuit: true };
    if (url.endsWith('.tsx')) {
      const { outputText } = ts.transpileModule(readFileSync(new URL(url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ESNext, jsx: ts.JsxEmit.ReactJSX } });
      return { format: 'module', source: outputText, shortCircuit: true };
    }
    return next(url, ctx);
  },
});
const { syncWidget } = (await import('../src/lib/widget-sync.ts')) as typeof import('../src/lib/widget-sync');

/** iPhone が保存できる値だけか。undefined の項目は、渡すときに部品が省く */
function assertStorable(v: unknown, at: string) {
  if (Array.isArray(v)) return v.forEach((x, i) => (assert.notEqual(x, undefined, `${at}[${i}]`), assertStorable(x, `${at}[${i}]`)));
  if (v !== null && typeof v === 'object') return Object.entries(v).forEach(([k, x]) => x !== undefined && assertStorable(x, `${at}.${k}`));
  assert.ok(typeof v === 'string' || typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v)), `${at} が ${v}`);
}
type Sent = { props: { skin?: { s: { uri: string }; m: { uri: string } }; empty: boolean } }[];
async function sent(data: AppData): Promise<Sent> {
  native.timelines.length = 0;
  await syncWidget(data);
  assert.equal(native.timelines.length, 1);
  assertStorable(native.timelines[0], 'timeline');
  return native.timelines[0] as Sent;
}
const app = (over: Partial<AppData> = {}): AppData => ({
  version: 1,
  oshis: [{ id: 'o', name: '星宮ひかり', colors: ['#FF5C9A'], createdAt: '' }],
  anniversaries: [{ id: 'b', oshiId: 'o', kind: 'birthday', title: '誕生日', date: '2000-03-05', repeatYearly: true }],
  ...over,
});

test('ウィジェット: 起動してすぐ iPhone に渡す初めの値に、null が入らない', () => {
  assert.ok(native.initial);
  assertStorable(native.initial, 'initial');
});

test('ウィジェット: 着せ替えなし・推しなし・記念日なし・写真なしでも、30日分のどこにも null が入らない', async () => {
  for (const d of [app(), app({ oshis: [], anniversaries: [] }), app({ anniversaries: [] }), app({ widgetStyle: 'dark' }), app({ widgetOshiId: 'gone' })]) {
    const t = await sent(d);
    assert.equal(t.length, 30);
    assert.ok(t.every((e) => !('skin' in e.props)));
  }
});

test('ウィジェット: 着せ替えを装備すると絵を渡し、元に戻すと絵の項目ごとなくなる', async () => {
  const on = await sent(app({ widgetItem: 'wg-jewel' }));
  assert.match(on[29].props.skin!.s.uri, /skin-wg-jewel-s/);
  assert.match(on[29].props.skin!.m.uri, /skin-wg-jewel-m/);
  const off = await sent(app({ widgetItem: undefined }));
  assert.ok(off.every((e) => !('skin' in e.props)));
});

test('ウィジェット: 着せ替えの絵を置けないときは、色だけのデザインを渡す', async () => {
  const place = native.place;
  for (const bad of [async () => null, async () => Promise.reject(new Error('x')), async (n: string) => (n.includes('-m-') ? null : 'file:///a')]) {
    native.place = bad;
    const t = await sent(app({ widgetItem: 'wg-jewel' }));
    assert.ok(t.every((e) => !('skin' in e.props)));
  }
  native.place = place;
});
