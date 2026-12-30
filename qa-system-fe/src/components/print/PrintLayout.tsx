import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Printer } from 'lucide-react';
import type { Company, FormMeta } from '@/domain/schemas';
import { formatDate } from '@/i18n';
import { Button } from '../ui/Button';
import { CompanyMark } from '../ui/CompanyMark';

type PrintCompany = Pick<Company, 'name' | 'department' | 'logoDataUrl' | 'primaryColor'>;

/** Controlled-form header: logo, company, department, form title; code / issue no. / issue date (company settings). */
export function PrintHeader({ company, form, subtitle }: { company: PrintCompany; form: FormMeta; subtitle?: ReactNode }) {
  const { t } = useTranslation();
  return (
    <header className="print-avoid-break mb-5 border border-black">
      <div className="grid grid-cols-[auto_1fr_auto] items-stretch">
        <div className="flex items-center justify-center border-e border-black p-3">
          <CompanyMark name={company.name} logoDataUrl={company.logoDataUrl} color={company.primaryColor} size="lg" className="!border-0" />
        </div>
        <div className="flex flex-col items-center justify-center px-4 py-2 text-center">
          <p className="text-[13pt] font-bold leading-tight">{company.name}</p>
          <p className="text-[10pt]">{company.department}</p>
          <p className="mt-1 text-[12pt] font-semibold uppercase tracking-wide">{form.title}</p>
          {subtitle && <p className="text-[9pt]">{subtitle}</p>}
        </div>
        <dl className="tabular grid min-w-[44mm] grid-cols-[auto_1fr] content-center gap-x-2 gap-y-0.5 border-s border-black p-2 text-[9pt]">
          <dt className="font-semibold">{t('print.formCode')}</dt>
          <dd dir="ltr" className="text-end">{form.code}</dd>
          <dt className="font-semibold">{t('print.issueNo')}</dt>
          <dd dir="ltr" className="text-end">{form.issueNo}</dd>
          <dt className="font-semibold">{t('print.issueDate')}</dt>
          <dd dir="ltr" className="text-end">{formatDate(form.issueDate)}</dd>
        </dl>
      </div>
    </header>
  );
}

export function PrintFooter({ company, form, preparedBy, reviewedBy }: { company: PrintCompany; form: FormMeta; preparedBy?: ReactNode; reviewedBy?: ReactNode }) {
  const { t } = useTranslation();
  return (
    <footer className="print-avoid-break mt-8">
      <div className="grid grid-cols-2 gap-8 text-[10pt]">
        {[
          [t('print.preparedBy'), preparedBy],
          [t('print.reviewedBy'), reviewedBy],
        ].map(([label, who]) => (
          <div key={String(label)}>
            <p className="font-semibold">{label}</p>
            <div className="mt-8 border-t border-black pt-1 text-[9pt]">{who}</div>
          </div>
        ))}
      </div>
      <p className="tabular mt-6 flex justify-between border-t border-black pt-1 text-[8pt]">
        <span>{company.name}</span>
        <span dir="ltr">
          {form.code} / {t('print.issueNo')} {form.issueNo} / {formatDate(form.issueDate)}
        </span>
      </p>
    </footer>
  );
}

export interface PrintLayoutProps {
  company: PrintCompany;
  form: FormMeta;
  subtitle?: ReactNode;
  preparedBy?: ReactNode;
  reviewedBy?: ReactNode;
  children: ReactNode;
}
/** A4 sheet with a screen-only toolbar (Back / Print). */
export function PrintLayout({ company, form, subtitle, preparedBy, reviewedBy, children }: PrintLayoutProps) {
  const { t } = useTranslation();
  const nav = useNavigate();
  return (
    <div className="min-h-dvh bg-sunken py-6 print:bg-white print:py-0">
      <div className="no-print mx-auto mb-4 flex w-[210mm] max-w-full items-center justify-between px-2">
        <Button variant="secondary" icon={<ArrowLeft className="size-4 rtl:rotate-180" aria-hidden />} onClick={() => nav(-1)}>
          {t('print.back')}
        </Button>
        <Button variant="primary" icon={<Printer className="size-4" aria-hidden />} onClick={() => window.print()}>
          {t('print.print')}
        </Button>
      </div>
      <article className="print-sheet mx-auto min-h-[297mm] w-[210mm] max-w-full rounded-sm p-[12mm] text-[10pt] shadow-pop">
        <PrintHeader company={company} form={form} subtitle={subtitle} />
        {children}
        <PrintFooter company={company} form={form} preparedBy={preparedBy} reviewedBy={reviewedBy} />
      </article>
    </div>
  );
}
