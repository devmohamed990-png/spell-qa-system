import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ImageUp, Trash } from 'lucide-react';
import { Button } from './Button';
import { CompanyMark } from './CompanyMark';

const MAX = 512 * 1024;
const TYPES = ['image/png', 'image/jpeg', 'image/svg+xml', 'image/webp'];

export interface LogoUploadProps {
  value: string | null;
  onChange: (dataUrl: string | null) => void;
  companyName: string;
  color?: string;
}
/** Reads an image into a data URL (stored in company.logoDataUrl). */
export function LogoUpload({ value, onChange, companyName, color }: LogoUploadProps) {
  const { t } = useTranslation();
  const ref = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const onFile = (file: File | undefined) => {
    if (!file) return;
    if (!TYPES.includes(file.type)) return setError(t('form.logoType'));
    if (file.size > MAX) return setError(t('form.logoTooBig'));
    setError(null);
    const r = new FileReader();
    r.onload = () => onChange(String(r.result));
    r.readAsDataURL(file);
  };
  return (
    <div className="flex items-center gap-4">
      <CompanyMark name={companyName} logoDataUrl={value} color={color} size="xl" />
      <div className="space-y-1.5">
        <div className="flex gap-2">
          <Button size="sm" icon={<ImageUp className="size-4" aria-hidden />} onClick={() => ref.current?.click()}>
            {t('form.chooseFile')}
          </Button>
          {value && (
            <Button size="sm" variant="ghost" icon={<Trash className="size-4" aria-hidden />} onClick={() => onChange(null)}>
              {t('form.removeLogo')}
            </Button>
          )}
        </div>
        <p className="text-xs text-fg-subtle">{t('form.logoHint')}</p>
        {error && <p role="alert" className="text-xs font-medium text-danger-ink">{error}</p>}
        <input ref={ref} type="file" accept={TYPES.join(',')} className="sr-only" aria-label={t('form.logo')} onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ''; }} />
      </div>
    </div>
  );
}
