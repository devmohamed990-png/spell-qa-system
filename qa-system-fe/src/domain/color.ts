/** QA-29: the brand colour is used only when its contrast with white is >= 4.5:1. */
export const DEFAULT_BRAND = '#2F6FED';

function toRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}
export function luminance(hex: string): number {
  const [r, g, b] = toRgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrastWithWhite(hex: string): number {
  return 1.05 / (luminance(hex) + 0.05);
}
export const isValidHex = (v: string) => /^#[0-9a-fA-F]{6}$/.test(v);
export function resolveBrand(color: string): { color: string; fallback: boolean; contrast: number } {
  const contrast = isValidHex(color) ? contrastWithWhite(color) : 0;
  if (!isValidHex(color) || contrast < 4.5) return { color: DEFAULT_BRAND, fallback: true, contrast };
  return { color, fallback: false, contrast };
}
export function mix(hex: string, withHex: string, amount: number): string {
  const a = toRgb(hex);
  const b = toRgb(withHex);
  const m = a.map((v, i) => Math.round(v + (b[i]! - v) * amount));
  return '#' + m.map((v) => v.toString(16).padStart(2, '0')).join('');
}
