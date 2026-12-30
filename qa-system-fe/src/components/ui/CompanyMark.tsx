import { cn } from './cn';

export interface CompanyMarkProps {
  name: string;
  logoDataUrl?: string | null;
  color?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}
export const initialsOf = (name: string): string => {
  const parts = name.replace(/\(.*?\)/g, '').trim().split(/\s+/).filter(Boolean);
  const s = parts.length > 1 ? parts[0]![0]! + parts[1]![0]! : (parts[0] ?? '?').slice(0, 2);
  return s.toUpperCase();
};
const dims = { sm: 'size-8 text-[11px] rounded-lg', md: 'size-10 text-xs rounded-[10px]', lg: 'size-12 text-sm rounded-xl', xl: 'size-16 text-lg rounded-2xl' };

/** Company logo, or a coloured initials tile when there is no logo. */
export function CompanyMark({ name, logoDataUrl, color = 'var(--brand)', size = 'md', className }: CompanyMarkProps) {
  if (logoDataUrl) {
    return (
      <span className={cn('inline-flex shrink-0 items-center justify-center overflow-hidden border border-line bg-white p-1', dims[size], className)}>
        <img src={logoDataUrl} alt="" className="size-full object-contain" />
      </span>
    );
  }
  return (
    <span
      aria-hidden
      className={cn('inline-flex shrink-0 items-center justify-center font-semibold tracking-wide text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.22),0_1px_2px_rgb(0_0_0/0.2)]', dims[size], className)}
      style={{ background: `linear-gradient(145deg, ${color}, color-mix(in oklab, ${color} 70%, black))` }}
    >
      {initialsOf(name)}
    </span>
  );
}
