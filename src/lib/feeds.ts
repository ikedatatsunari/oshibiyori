import type { OshiLinks } from './types.ts';

export type FeedItem = {
  id: string;
  source: 'youtube' | 'site';
  title: string;
  url: string;
  date?: string;
  thumb?: string;
};

const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

export function decode(s: string): string {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&([a-z]+);/gi, (m, n) => ENT[n.toLowerCase()] ?? m)
    .replace(/<[^>]+>/g, '')
    .trim();
}

function tag(block: string, name: string): string | undefined {
  const m = block.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i'));
  return m ? decode(m[1]) : undefined;
}

function attr(block: string, name: string, a: string): string | undefined {
  const re = new RegExp(`<${name}\\b[^>]*>`, 'gi');
  for (const m of block.matchAll(re)) {
    const v = m[0].match(new RegExp(`\\b${a}=["']([^"']+)["']`, 'i'));
    // Atom の link は rel="alternate"（または rel なし）を優先
    if (v && (name !== 'link' || !/rel=["'](?!alternate)/i.test(m[0]))) return decode(v[1]);
  }
  return undefined;
}

/** RSS 2.0 / Atom（YouTube のフィードを含む）を読む */
export function parseFeed(xml: string, source: FeedItem['source']): FeedItem[] {
  const blocks = [...xml.matchAll(/<(item|entry)\b[\s\S]*?<\/\1>/gi)].map((m) => m[0]);
  return blocks
    .map((b) => {
      const vid = tag(b, 'yt:videoId');
      const url = vid ? `https://www.youtube.com/watch?v=${vid}` : (attr(b, 'link', 'href') ?? tag(b, 'link') ?? tag(b, 'guid') ?? '');
      const date = tag(b, 'published') ?? tag(b, 'pubDate') ?? tag(b, 'updated') ?? tag(b, 'dc:date');
      const thumb = vid ? `https://i.ytimg.com/vi/${vid}/mqdefault.jpg` : (attr(b, 'media:thumbnail', 'url') ?? attr(b, 'enclosure', 'url'));
      const d = date ? new Date(date) : undefined;
      return { id: url, source, title: tag(b, 'title') ?? '', url, date: d && !isNaN(d.getTime()) ? d.toISOString() : undefined, thumb };
    })
    .filter((i) => i.url && i.title);
}

/** URL から YouTube のチャンネルIDを取り出す（/channel/UC… の形のときだけ） */
export function channelIdFromUrl(url: string): string | undefined {
  return url.match(/\/channel\/(UC[\w-]{22})/)?.[1] ?? (/^UC[\w-]{22}$/.test(url.trim()) ? url.trim() : undefined);
}

/** チャンネルページのHTMLからチャンネルIDを探す */
export function channelIdFromHtml(html: string): string | undefined {
  return (
    html.match(/<link rel="canonical" href="https:\/\/www\.youtube\.com\/channel\/(UC[\w-]{22})"/)?.[1] ??
    html.match(/"externalId":"(UC[\w-]{22})"/)?.[1] ??
    html.match(/"channelId":"(UC[\w-]{22})"/)?.[1]
  );
}

/** HTMLの <link rel="alternate" type="application/rss+xml"> からフィードURLを探す */
export function discoverFeed(html: string, base: string): string | undefined {
  for (const m of html.matchAll(/<link\b[^>]*>/gi)) {
    const l = m[0];
    if (!/type=["']application\/(rss|atom)\+xml["']/i.test(l)) continue;
    const href = l.match(/href=["']([^"']+)["']/i)?.[1];
    if (!href) continue;
    try {
      return new URL(decode(href), base).toString();
    } catch {
      continue;
    }
  }
  return undefined;
}

export const isFeedXml = (s: string) => /^\s*(<\?xml|<rss|<feed)/i.test(s) || /<(rss|feed)\b/i.test(s.slice(0, 600));

/** 入力を https:// 付きのURLに直す。SNSはIDだけでも可 */
export function normalizeLink(kind: keyof OshiLinks, v: string): string | undefined {
  const t = v.trim();
  if (!t) return undefined;
  if (/^https?:\/\//i.test(t)) return t;
  const id = t.replace(/^@/, '');
  switch (kind) {
    case 'x':
      return `https://x.com/${id}`;
    case 'instagram':
      return `https://www.instagram.com/${id}`;
    case 'tiktok':
      return `https://www.tiktok.com/@${id}`;
    case 'youtube':
      return /^UC[\w-]{22}$/.test(id) ? `https://www.youtube.com/channel/${id}` : `https://www.youtube.com/@${id}`;
    default:
      return `https://${t}`;
  }
}

export function sortFeed(items: FeedItem[]): FeedItem[] {
  return [...items].sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''));
}
