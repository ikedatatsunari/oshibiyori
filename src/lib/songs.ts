import type { ThemeSong } from './types.ts';

export type SongHit = ThemeSong & { id: number };

type ItunesTrack = {
  trackId: number;
  trackName?: string;
  artistName?: string;
  artworkUrl100?: string;
  previewUrl?: string;
  trackViewUrl?: string;
  kind?: string;
};

/** iTunes Search API の結果を曲の候補に直す */
export function parseItunes(json: { results?: ItunesTrack[] }): SongHit[] {
  return (json.results ?? [])
    // 曲のページがない曲は、バッジのリンク先がなく、Appleの条件を満たせないので出さない
    .filter((r) => r.kind === 'song' && r.trackName && r.previewUrl && r.trackViewUrl)
    .map((r) => ({
      id: r.trackId,
      title: r.trackName!,
      artist: r.artistName,
      artwork: r.artworkUrl100?.replace('100x100bb', '300x300bb'),
      previewUrl: r.previewUrl,
      storeUrl: r.trackViewUrl,
    }));
}

export const itunesSearchUrl = (q: string) => `https://itunes.apple.com/search?${new URLSearchParams({ term: q.trim(), country: 'JP', media: 'music', entity: 'song', limit: '25', lang: 'ja_jp' })}`;

export const songSrc = (s?: ThemeSong) => s?.fileUri ?? s?.previewUrl;
/** 検索で選んだ曲（Appleの30秒の試聴）か。自分で取り込んだ曲と見本の曲は false */
export const isPreview = (s?: ThemeSong) => !!s && !s.fileUri && !!s.previewUrl;

const applePage = (s: ThemeSong) => s.storeUrl ?? `https://music.apple.com/jp/search?term=${encodeURIComponent([s.title, s.artist].filter(Boolean).join(' '))}`;
/** その曲を買える iTunes Store のページ。app=itunes を付けないと Apple Music が開く */
export function storeLink(s: ThemeSong): string {
  const url = applePage(s);
  return `${url}${url.includes('?') ? '&' : '?'}app=itunes`;
}

/** フルで聴くためのリンク。Appleの試聴・ジャケットを出している画面では、ほかのサービスへは案内しない */
export function listenLinks(s: ThemeSong): { label: string; url: string }[] {
  const q = encodeURIComponent([s.title, s.artist].filter(Boolean).join(' '));
  const out: { label: string; url: string }[] = [];
  out.push({ label: 'Apple Music', url: applePage(s) });
  if (isPreview(s)) return out;
  out.push({ label: 'Spotify', url: `https://open.spotify.com/search/${q}` });
  out.push({ label: 'YouTube', url: `https://www.youtube.com/results?search_query=${q}` });
  return out;
}
