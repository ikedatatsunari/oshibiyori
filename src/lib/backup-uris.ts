/** データ（JSON文字列）の中の file:// を重複なしで拾う */
export function fileUris(json: string): string[] {
  return [...new Set(json.match(/file:\/\/[^"\\]+/g) ?? [])];
}

/** データ（JSON文字列）の中の file:// を fix で付け替える（変わらないものはそのまま） */
export function rebaseFileUris(json: string, fix: (uri: string) => string): string {
  let out = json;
  for (const uri of fileUris(json)) {
    const next = fix(uri);
    if (next !== uri) out = out.split(uri).join(next);
  }
  return out;
}
