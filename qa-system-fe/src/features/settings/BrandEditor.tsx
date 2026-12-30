import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ImageUp, Trash } from 'lucide-react';
import { contrastWithWhite, isValidHex, resolveBrand } from '@/domain/color';
import type { FormMeta } from '@/domain/schemas';
import { Button, Card, CardHeader, ColorPicker, CompanyMark, Badge } from '@/components/ui';
import { PrintHeader } from '@/components/print';
import { checkLogoFile } from './lib';

export function LogoField({ value, onChange, companyName, color, disabled }: { value: string | null; onChange: (v: string | null) => void; companyName: string; color?: string; disabled?: boolean }) {
  const { t } = useTranslation('settings');
  const ref = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const onFile = (file: File | undefined) => {
    if (!file) return;
    const problem = checkLogoFile(file);
    if (problem) return setError(t(problem === 'TYPE' ? 'branding.logoType' : 'branding.logoSize'));
    setError(null);
    const r = new FileReader();
    r.onload = () => onChange(String(r.result));
    r.readAsDataURL(file);
  };
  return (
    <div className="flex items-center gap-4">
      <CompanyMark name={companyName || '?'} logoDataUrl={value} color={color} size="xl" />
      <div className="space-y-1.5">
        <div className="flex gap-2">
          <Button size="sm" disabled={disabled} icon={<ImageUp className="size-4" aria-hidden />} onClick={() => ref.current?.click()}>
            {t('branding.chooseLogo')}
          </Button>
          {value && (
            <Button size="sm" variant="ghost" disabled={disabled} icon={<Trash className="size-4" aria-hidden />} onClick={() => onChange(null)}>
              {t('branding.removeLogo')}
            </Button>
          )}
        </div>
        <p className="text-xs text-fg-subtle">{t('branding.logoHint')}</p>
        {error && <p role="alert" data-testid="logo-error" className="text-xs font-medium text-danger-ink">{error}</p>}
        <input ref={ref} type="file" data-testid="logo-input" accept="image/png,image/svg+xml,image/jpeg" className="sr-only" aria-label={t('branding.logo')} onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ''; }} />
      </div>
    </div>
  );
}

export interface BrandPreviewProps {
  name: string;
  shortName: string;
  department: string;
  logoDataUrl: string | null;
  color: string;
  form: FormMeta;
}
/** Live preview: sidebar, button, badge and the print header, painted with the resolved brand colour. */
export function BrandPreview({ name, shortName, department, logoDataUrl, color, form }: BrandPreviewProps) {
  const { t } = useTranslation('settings');
  const brand = resolveBrand(color).color;
  return (
    <Card padded={false} className="overflow-hidden" data-testid="brand-preview">
      <div className="border-b border-line px-5 py-3">
        <h3 className="text-[15px] font-semibold text-fg">{t('branding.preview')}</h3>
      </div>
      <div className="grid gap-0 sm:grid-cols-[11rem_1fr]">
        <div className="space-y-2 bg-slate-900 p-4 text-white" aria-label={t('branding.previewSidebar')} role="group">
          <div className="flex items-center gap-2">
            <CompanyMark name={name || '?'} logoDataUrl={logoDataUrl} color={brand} size="sm" />
            <span className="truncate text-sm font-semibold">{shortName || name}</span>
          </div>
          <div className="rounded-md px-2 py-1.5 text-[13px] font-medium" style={{ background: brand }}>{t('branding.previewActive')}</div>
          <div className="px-2 py-1.5 text-[13px] text-slate-300">{t('branding.previewItem')}</div>
        </div>
        <div className="space-y-4 p-5">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex h-9 items-center rounded-lg px-3.5 text-sm font-medium text-white" style={{ background: brand }}>{t('branding.previewButton')}</span>
            <span className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-xs font-medium" style={{ color: brand, borderColor: brand }}>
              <span className="size-1.5 rounded-full" style={{ background: brand }} aria-hidden />
              {t('branding.previewBadge')}
            </span>
          </div>
          <div className="rounded-lg border border-line bg-white p-3 text-black" aria-label={t('branding.previewPrint')} role="group">
            <PrintHeader company={{ name, department, logoDataUrl, primaryColor: brand }} form={form} />
          </div>
        </div>
      </div>
    </Card>
  );
}

export interface BrandEditorProps {
  name: string;
  shortName: string;
  department: string;
  logoDataUrl: string | null;
  color: string;
  form: FormMeta;
  onChange: (patch: { logoDataUrl?: string | null; primaryColor?: string }) => void;
  disabled?: boolean;
}
/** Logo + colour + contrast message (QA-29) + live preview. Used by Settings and the new-company wizard. */
export function BrandEditor({ name, shortName, department, logoDataUrl, color, form, onChange, disabled }: BrandEditorProps) {
  const { t } = useTranslation('settings');
  const brand = resolveBrand(color);
  const ratio = isValidHex(color) ? contrastWithWhite(color) : 0;
  return (
    <div className="grid gap-5 xl:grid-cols-2">
      <Card>
        <CardHeader title={t('branding.identity')} description={t('branding.identityHint')} />
        <div className="space-y-6">
          <LogoField value={logoDataUrl} companyName={name} color={brand.color} disabled={disabled} onChange={(v) => onChange({ logoDataUrl: v })} />
          <fieldset disabled={disabled} className="space-y-2">
            <legend className="mb-1.5 text-[13px] font-medium text-fg">{t('branding.primaryColor')}</legend>
            <ColorPicker value={color} onChange={(c) => onChange({ primaryColor: c })} label={t('branding.primaryColor')} />
            {brand.fallback ? (
              <p role="status" data-testid="brand-fallback" className="rounded-lg border border-warning-line bg-warning-soft px-3 py-2 text-[13px] text-warning-ink">
                {t('branding.contrastFallback', { ratio: ratio.toFixed(1), color: brand.color })}
              </p>
            ) : (
              <p className="flex items-center gap-2 text-[13px] text-fg-subtle"><Badge tone="success" size="sm">AA</Badge>{t('branding.contrastPass', { ratio: ratio.toFixed(1) })}</p>
            )}
          </fieldset>
        </div>
      </Card>
      <BrandPreview name={name} shortName={shortName} department={department} logoDataUrl={logoDataUrl} color={color} form={form} />
    </div>
  );
}
