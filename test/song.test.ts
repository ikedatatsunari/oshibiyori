import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

import { songEngine, type SongAudio } from '../src/lib/song-engine.ts';
import { isPreview, listenLinks, storeLink } from '../src/lib/songs.ts';
import type { ThemeSong } from '../src/lib/types.ts';

const searched: ThemeSong = { title: '検索した曲', previewUrl: 'https://p/a.m4a', storeUrl: 'https://music.apple.com/jp/album/a/1?i=2&uo=4' };
const other: ThemeSong = { ...searched, title: '別の曲', previewUrl: 'https://p/b.m4a' };
const mine: ThemeSong = { title: '取り込んだ曲', fileUri: 'file:///d/songs/a.m4a' };

/** 音の代わり。end() で曲の終わりまで進める。くり返しなら頭に戻って流れ続ける */
function speaker() {
  const heard: string[] = [];
  const a = { src: '', on: false, atEnd: false, back: false, gone: 0, tell: (_: { didJustFinish: boolean; error?: unknown }) => {} };
  const audio: SongAudio = {
    loop: false,
    volume: 1,
    play() {
      if (a.atEnd) return;
      a.on = true;
      heard.push(a.src);
    },
    pause: () => void (a.on = false),
    remove() {
      a.gone++;
      a.on = a.atEnd = a.back = false;
    },
    replace(src) {
      a.src = src;
      a.atEnd = false;
    },
    seekTo: async () => void (a.atEnd = false),
    addListener: (_, f) => void (a.tell = f),
  };
  const engine = songEngine(
    (src) => {
      a.src = src;
      return audio;
    },
    async () => {},
  );
  const end = () => {
    if (!a.on) return;
    if (audio.loop) return void heard.push(a.src);
    a.on = false;
    a.atEnd = true;
    a.tell({ didJustFinish: true });
  };
  /** expo-audio と同じ動き: 裏に回ると止め、戻ると、手放していない限り自分で続きを流す */
  const hide = () => {
    a.back = a.on;
    a.on = false;
    engine.background();
  };
  const show = () => {
    if (a.back) a.on = true;
    a.back = false;
  };
  return { engine, heard, end, hide, show, sounding: () => a.on, fail: () => a.tell({ didJustFinish: false, error: 'x' }) };
}

test('検索した曲は、画面を開いただけでは流れない。取り込んだ曲は流れて、くり返す', async () => {
  const s = speaker();
  await s.engine.auto(searched);
  await s.engine.auto(undefined);
  assert.deepEqual(s.heard, []);
  await s.engine.auto(mine);
  s.end();
  s.end();
  assert.equal(s.heard.length, 3);
  assert.ok(s.engine.playing(mine));
});

test('検索した曲は、▶で1回だけ流れて止まる。もう一度押すと、頭からまた1回', async () => {
  const s = speaker();
  let told = 0;
  s.engine.subscribe(() => told++);
  await s.engine.play(searched);
  assert.ok(s.engine.playing(searched));
  s.end();
  assert.deepEqual([s.sounding(), s.engine.playing(searched), s.heard.length, told], [false, false, 1, 2]);
  s.end();
  assert.equal(s.heard.length, 1);
  await s.engine.play(searched);
  assert.deepEqual([s.sounding(), s.heard.length], [true, 2]);
});

test('取り込んだ曲がくり返しているときに試聴へ替えても、試聴は1回で止まる', async () => {
  const s = speaker();
  await s.engine.play(mine);
  await s.engine.play(searched);
  assert.ok(!s.engine.playing(mine));
  s.end();
  assert.ok(!s.sounding());
  await s.engine.play(other);
  assert.ok(s.engine.playing(other) && !s.engine.playing(searched));
});

test('流す用意の間に画面を離れたら、あとから流れ出さない。読めなければ▶に戻る', async () => {
  const s = speaker();
  const wait = s.engine.auto(mine);
  s.engine.stop();
  await wait;
  assert.ok(!s.sounding() && !s.engine.playing(mine));
  await s.engine.play(searched);
  s.fail();
  assert.ok(!s.engine.playing(searched));
});

test('前に検索で設定した曲も、設定はそのままで試聴あつかいになる。バッジは iTunes Store を開く', () => {
  const old = JSON.parse('{"title":"A","artist":"B","artwork":"https://a/300x300bb.jpg","previewUrl":"https://p/a.m4a","storeUrl":"https://music.apple.com/jp/album/a/1?i=2&uo=4","id":2}');
  assert.ok(isPreview(old));
  assert.ok(!isPreview(mine) && !isPreview(undefined) && !isPreview({ title: '曲' }));
  assert.equal(storeLink(old), 'https://music.apple.com/jp/album/a/1?i=2&uo=4&app=itunes');
  assert.equal(storeLink({ title: 'A', storeUrl: 'https://music.apple.com/jp/album/a/1' }), 'https://music.apple.com/jp/album/a/1?app=itunes');
});

test('バッジは Apple が配っている絵から変えていない', () => {
  const sha = (f: string) => createHash('sha256').update(readFileSync(new URL(`../assets/itunes/${f}`, import.meta.url))).digest('hex');
  assert.equal(sha('US_UK_iTunes_Store_Get_Badge_RGB_012618.svg'), '1509ad061e178ab3acb8095ef5488cdc02f8a3b8c196b6e44b661051ae8bbd4f');
  assert.equal(sha('iTunes_Store_Small_Badge_RGB_012318.svg'), '35013ee9a557b4f68e4a8e6572672766e5aa5e40d268ec41ca514c1c55bd3355');
});

test('試聴はアプリが裏に回ると終わり、戻っても流れない。もう一度▶で頭から1回。取り込んだ曲は今までどおり続きから', async () => {
  const s = speaker();
  await s.engine.play(searched);
  s.hide();
  assert.ok(!s.engine.playing(searched));
  s.show();
  assert.ok(!s.sounding());
  await s.engine.play(searched);
  assert.ok(s.sounding() && s.engine.playing(searched));
  s.end();
  assert.ok(!s.engine.playing(searched));
  await s.engine.auto(mine);
  s.hide();
  s.show();
  assert.ok(s.sounding() && s.engine.playing(mine));
});

test('流す用意の間に裏へ回った試聴も、あとから流れ出さない', async () => {
  const s = speaker();
  const wait = s.engine.play(searched);
  s.hide();
  await wait;
  assert.ok(!s.sounding() && !s.engine.playing(searched));
});

test('検索した曲のフルで聴くリンクは Apple Music だけ', () => {
  assert.deepEqual(listenLinks(searched), [{ label: 'Apple Music', url: searched.storeUrl }]);
});
