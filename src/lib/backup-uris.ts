/** データ（JSON文字列）の中の file:// を重複なしで拾う */
export function fileUris(json: string): string[] {
  return [...new Set(json.match(/file:\/\/[^"\\]+/g) ?? [])];
}
