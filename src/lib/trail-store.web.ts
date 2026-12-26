const KEY = 'trail-v1';

export const readTrail = (): string | null => (typeof localStorage === 'undefined' ? null : localStorage.getItem(KEY));
export const writeTrail = (text: string) => localStorage.setItem(KEY, text);
