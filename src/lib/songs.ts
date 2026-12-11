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
    .filter((r) => r.kind === 'song' && r.trackName && r.previewUrl)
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

/** フルで聴くためのリンク */
export function listenLinks(s: ThemeSong): { label: string; url: string }[] {
  const q = encodeURIComponent([s.title, s.artist].filter(Boolean).join(' '));
  const out: { label: string; url: string }[] = [];
  out.push({ label: 'Apple Music', url: s.storeUrl ?? `https://music.apple.com/jp/search?term=${q}` });
  out.push({ label: 'Spotify', url: `https://open.spotify.com/search/${q}` });
  out.push({ label: 'YouTube', url: `https://www.youtube.com/results?search_query=${q}` });
  return out;
}
