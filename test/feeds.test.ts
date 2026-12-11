import assert from 'node:assert/strict';
import { test } from 'node:test';

import { channelIdFromHtml, channelIdFromUrl, discoverFeed, isFeedXml, normalizeLink, parseFeed, sortFeed } from '../src/lib/feeds.ts';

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
