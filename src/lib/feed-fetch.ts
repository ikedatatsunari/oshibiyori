import AsyncStorage from '@react-native-async-storage/async-storage';

import { channelIdFromHtml, channelIdFromUrl, discoverFeed, isFeedXml, parseFeed, sortFeed, type FeedItem } from './feeds';
import type { Oshi, OshiLinks } from './types';

const TTL = 30 * 60 * 1000;

async function get(url: string): Promise<string> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 12000);
  try {
    const r = await fetch(url, { signal: ctl.signal, headers: { 'Accept-Language': 'ja,en;q=0.8' } });
    if (!r.ok) throw new Error(String(r.status));
    return await r.text();
  } finally {
    clearTimeout(t);
  }
}

/** YouTube のURL（@ハンドルでも可）からチャンネルIDを調べる */
export async function resolveChannelId(url: string): Promise<string | undefined> {
  const direct = channelIdFromUrl(url);
  if (direct) return direct;
  try {
    return channelIdFromHtml(await get(url));
  } catch {
    return undefined;
  }
}

/** サイトURLからRSS/AtomのURLを探す（URL自体がフィードならそのまま） */
export async function resolveFeedUrl(url: string): Promise<string | undefined> {
  try {
    const body = await get(url);
    if (isFeedXml(body)) return url;
    return discoverFeed(body, url);
  } catch {
    return undefined;
  }
}

/** 登録先を調べ直して links を完成させる（保存時に呼ぶ） */
export async function completeLinks(l: OshiLinks): Promise<OshiLinks> {
  const out = { ...l };
  out.youtubeChannelId = l.youtube ? await resolveChannelId(l.youtube) : undefined;
  out.feed = l.site ? await resolveFeedUrl(l.site) : undefined;
  return out;
}

type Cache = { at: number; items: FeedItem[] };

/** 推しの新着（YouTube＋公式サイト）。30分はキャッシュを使う */
export async function loadOshiFeed(oshi: Oshi, force = false): Promise<FeedItem[]> {
  const l = oshi.links;
  if (!l?.youtubeChannelId && !l?.feed) return [];
  const key = `feed:${oshi.id}:${l.youtubeChannelId ?? ''}:${l.feed ?? ''}`;
  const cached = await AsyncStorage.getItem(key).then((s) => (s ? (JSON.parse(s) as Cache) : null)).catch(() => null);
  if (!force && cached && Date.now() - cached.at < TTL) return cached.items;
  const jobs: Promise<FeedItem[]>[] = [];
  if (l.youtubeChannelId) jobs.push(get(`https://www.youtube.com/feeds/videos.xml?channel_id=${l.youtubeChannelId}`).then((x) => parseFeed(x, 'youtube')));
  if (l.feed) jobs.push(get(l.feed).then((x) => parseFeed(x, 'site')));
  const res = await Promise.allSettled(jobs);
  const ok = res.filter((r) => r.status === 'fulfilled');
  if (!ok.length) return cached?.items ?? [];
  const items = sortFeed(ok.flatMap((r) => (r as PromiseFulfilledResult<FeedItem[]>).value)).slice(0, 20);
  await AsyncStorage.setItem(key, JSON.stringify({ at: Date.now(), items } satisfies Cache)).catch(() => {});
  return items;
}
