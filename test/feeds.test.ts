import assert from 'node:assert/strict';
import { test } from 'node:test';

import { channelIdFromHtml, channelIdFromUrl, discoverFeed, isFeedXml, normalizeLink, parseFeed, sortFeed } from '../src/lib/feeds.ts';

import { itunesSearchUrl, listenLinks, parseItunes } from '../src/lib/songs.ts';

import { defaultRoom, pruneRoom, SLOTS } from '../src/lib/room3d.ts';

import { autoFill, slotPoints, usage } from '../src/lib/itabag.ts';

import { balances, settle } from '../src/lib/lives.ts';

const CID = 'UC1234567890abcdefghijkl'.slice(0, 24);

test('YouTube Atom feed', () => {
  const xml = `<?xml version="1.0"?><feed xmlns:yt="x"><entry><id>yt:video:abc</id><yt:videoId>abc123</yt:videoId><title>配信 &amp; 雑談</title><link rel="alternate" href="https://www.youtube.com/watch?v=abc123"/><published>2026-12-10T12:00:00+00:00</published></entry></feed>`;
  const [i] = parseFeed(xml, 'youtube');
  assert.equal(i.title, '配信 & 雑談');
  assert.equal(i.url, 'https://www.youtube.com/watch?v=abc123');
  assert.equal(i.thumb, 'https://i.ytimg.com/vi/abc123/mqdefault.jpg');
  assert.equal(i.date, '2026-12-10T12:00:00.000Z');
});

test('RSS 2.0 with CDATA', () => {
  const xml = `<rss><channel><title>site</title><item><title><![CDATA[ライブ決定！]]></title><link>https://ex.jp/news/1</link><pubDate>Thu, 10 Dec 2026 09:00:00 +0900</pubDate></item><item><title>古い</title><link>https://ex.jp/news/0</link><pubDate>Mon, 01 Dec 2026 09:00:00 +0900</pubDate></item></channel></rss>`;
  const items = sortFeed(parseFeed(xml, 'site'));
  assert.equal(items.length, 2);
  assert.equal(items[0].title, 'ライブ決定！');
  assert.equal(items[0].url, 'https://ex.jp/news/1');
});

test('channel id', () => {
  assert.equal(channelIdFromUrl(`https://www.youtube.com/channel/${CID}`), CID);
  assert.equal(channelIdFromUrl('https://www.youtube.com/@foo'), undefined);
  assert.equal(channelIdFromHtml(`<link rel="canonical" href="https://www.youtube.com/channel/${CID}">`), CID);
  assert.equal(channelIdFromHtml(`..."externalId":"${CID}"...`), CID);
});

test('discover feed', () => {
  const html = `<head><link rel="stylesheet" href="a.css"><link rel="alternate" type="application/rss+xml" title="RSS" href="/feed.xml"></head>`;
  assert.equal(discoverFeed(html, 'https://ex.jp/blog/'), 'https://ex.jp/feed.xml');
  assert.equal(discoverFeed('<html></html>', 'https://ex.jp'), undefined);
  assert.ok(isFeedXml('<?xml version="1.0"?><rss>'));
  assert.ok(!isFeedXml('<!doctype html><html>'));
});

test('normalize links', () => {
  assert.equal(normalizeLink('x', '@oshi'), 'https://x.com/oshi');
  assert.equal(normalizeLink('tiktok', 'oshi'), 'https://www.tiktok.com/@oshi');
  assert.equal(normalizeLink('youtube', '@oshi'), 'https://www.youtube.com/@oshi');
  assert.equal(normalizeLink('site', 'ex.jp'), 'https://ex.jp');
  assert.equal(normalizeLink('x', ' '), undefined);
});

test('itunes parse', () => {
  const hits = parseItunes({ results: [{ trackId: 1, kind: 'song', trackName: '曲', artistName: '推し', artworkUrl100: 'https://a/100x100bb.jpg', previewUrl: 'https://p.m4a', trackViewUrl: 'https://music.apple.com/x' }, { trackId: 2, kind: 'music-video', trackName: 'MV', previewUrl: 'x' }] });
  assert.equal(hits.length, 1);
  assert.equal(hits[0].artwork, 'https://a/300x300bb.jpg');
  assert.equal(parseItunes({ results: [{ trackId: 3, kind: 'song', trackName: 'ページなし', previewUrl: 'https://p.m4a' }] }).length, 0, '曲のページがなければ出さない');
  assert.ok(itunesSearchUrl('推し 曲').includes('country=JP'));
  assert.equal(listenLinks({ title: 'A', artist: 'B' })[1].url, 'https://open.spotify.com/search/A%20B');
});

test('room3d default + prune', () => {
  const o = { id: 'a', name: 'A', colors: ['#f00'], createdAt: '', cutoutUri: 'file:///c.png' };
  const g = { id: 'g1', name: 'アクスタ', count: 1, imageUri: 'file:///g.png', cutout: true, oshiIds: [], createdAt: '' };
  const r = defaultRoom([o], [g], ['prop-plant'], ['prop-plant']);
  assert.deepEqual(r.slots['floor-c'], { kind: 'cutout', ref: 'a' });
  assert.deepEqual(r.slots['shelf-0-0'], { kind: 'goods', ref: 'g1' });
  assert.deepEqual(r.slots['shelf-0-1'], { kind: 'item', ref: 'prop-plant' });
  const p = pruneRoom(r, [o], []);
  assert.equal(p.slots['shelf-0-0'], undefined);
  assert.equal(new Set(SLOTS.map((s) => s.id)).size, SLOTS.length);
});

test('itabag', () => {
  assert.equal(slotPoints('square', 4).length, 16);
  const heart = slotPoints('heart', 5);
  assert.ok(heart.length > 10 && heart.length < 49, String(heart.length));
  const round = slotPoints('round', 5);
  assert.ok(round.length > 15, String(round.length));
  const g = (id: string, count: number) => ({ id, name: id, count, imageUri: '', cutout: true, oshiIds: [], createdAt: '' });
  const s = autoFill([g('a', 2), g('b', 5)], 9);
  assert.deepEqual(s.slice(0, 7), ['b', 'b', 'b', 'b', 'b', 'a', 'a']);
  assert.equal(s[8], null);
  assert.equal(usage(s).get('b'), 5);
});

test('warikan', () => {
  const m = ['わたし', 'A', 'B'];
  const ex = [
    { key: '1', label: 'ホテル', amount: 30000, payer: 'わたし', among: [] },
    { key: '2', label: '新幹線', amount: 9000, payer: 'A', among: ['A', 'B'] },
  ];
  const b = balances(ex, m);
  assert.equal(Math.round(b.get('わたし')!), 20000);
  const s = settle(ex, m);
  const sum = (n: string) => s.filter((x) => x.to === n).reduce((a, x) => a + x.amount, 0);
  assert.equal(sum('わたし'), 20000);
  assert.equal(s.reduce((a, x) => a + x.amount, 0), 20000);
  assert.ok(s.length <= 2);
});
