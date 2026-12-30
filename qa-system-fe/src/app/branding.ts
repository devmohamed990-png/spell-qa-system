import { resolveBrand } from '@/domain/color';

/**
 * Company colour (QA-29, with the contrast fallback) -> `--company` on <html>.
 * It only tints the company logo/initials tile, the company mark in the switcher and printed forms.
 * The interface colours (primary, sidebar, ...) come from the theme and are never overridden.
 */
export function applyBrand(color: string | undefined | null, el: HTMLElement = document.documentElement): { color: string; fallback: boolean } {
  if (!color) {
    el.style.removeProperty('--company');
    return { color: resolveBrand('').color, fallback: false };
  }
  const r = resolveBrand(color);
  el.style.setProperty('--company', r.color);
  return { color: r.color, fallback: r.fallback };
}

export function resetBrand(el: HTMLElement = document.documentElement): void {
  el.style.removeProperty('--company');
}
