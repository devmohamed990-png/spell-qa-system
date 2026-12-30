import type { EvaluationTemplate } from '../schemas';

const t = (en: string, ar: string) => ({ en, ar });
const opt = (key: string, en: string, ar: string, points: number) => ({ key, label: t(en, ar), points });

export const LIBRARY_IDS = ['PHARMA_RM_STANDARD_100', 'BLANK'] as const;
export type LibraryId = (typeof LIBRARY_IDS)[number];

/** The ADWIA FQA-P-050 scheme (R-4 / QA-4). Only place besides the seed where this scheme is named. */
export const PHARMA_RM_STANDARD_100: EvaluationTemplate = {
  version: 1,
  name: 'PHARMA_RM_STANDARD_100',
  criteria: [
    { key: 'delivery', label: t('Delivery', 'التسليم'), weight: 25, options: [
      opt('ON_TIME', 'On time', 'في الموعد', 25), opt('DELAY_1W', 'Delay 1 week', 'تأخير أسبوع', 20),
      opt('DELAY_1M', 'Delay up to 1 month', 'تأخير حتى شهر', 15), opt('DELAY_2M', 'Delay 1 to 2 months', 'تأخير من شهر إلى شهرين', 10),
      opt('DELAY_OVER_2M', 'Delay more than 2 months', 'تأخير أكثر من شهرين', 0) ] },
    { key: 'price', label: t('Price', 'السعر'), weight: 10, options: [
      opt('LOWER', 'Lower', 'أقل', 10), opt('COMPARABLE', 'Comparable', 'مماثل', 5), opt('HIGHER', 'Higher', 'أعلى', 0) ] },
    { key: 'quantity', label: t('Quantity', 'الكمية'), weight: 15, options: [
      opt('GOOD', 'Good', 'جيد', 15), opt('MODERATE', 'Moderate', 'متوسط', 10), opt('POOR', 'Poor', 'ضعيف', 5) ] },
    { key: 'quality', label: t('Quality', 'الجودة'), weight: 50, options: [
      opt('PASS', 'Pass', 'مطابق', 50), opt('FAIL', 'Fail', 'غير مطابق', 0) ] },
  ],
  decisions: [
    { key: 'CONFORM', label: t('Conform', 'مطابق'), tone: 'success', linkedCriterion: 'quality', linkedOption: 'PASS' },
    { key: 'REJECT', label: t('Reject', 'مرفوض'), tone: 'danger', linkedCriterion: 'quality', linkedOption: 'FAIL' },
    { key: 'HOLD', label: t('Hold', 'معلق'), tone: 'warning', linkedCriterion: 'quality', linkedOption: null },
  ],
  bands: [
    { key: 'ACCEPTED', label: t('Accepted Performance', 'أداء مقبول'), minPercent: 80, tone: 'success' },
    { key: 'CONDITIONAL', label: t('Conditionally Accepted', 'مقبول بشروط'), minPercent: 60, tone: 'warning' },
    { key: 'REJECTED', label: t('Rejected Performance', 'أداء مرفوض'), minPercent: 0, tone: 'danger' },
  ],
};

export const BLANK: EvaluationTemplate = {
  version: 1,
  name: 'Custom template',
  criteria: [
    { key: 'quality', label: t('Quality', 'الجودة'), weight: 100, options: [opt('PASS', 'Pass', 'مطابق', 100), opt('FAIL', 'Fail', 'غير مطابق', 0)] },
  ],
  decisions: [
    { key: 'ACCEPT', label: t('Accept', 'قبول'), tone: 'success', linkedCriterion: 'quality', linkedOption: 'PASS' },
    { key: 'REJECT', label: t('Reject', 'رفض'), tone: 'danger', linkedCriterion: 'quality', linkedOption: 'FAIL' },
  ],
  bands: [
    { key: 'GOOD', label: t('Good', 'جيد'), minPercent: 80, tone: 'success' },
    { key: 'FAIR', label: t('Fair', 'مقبول'), minPercent: 50, tone: 'warning' },
    { key: 'POOR', label: t('Poor', 'ضعيف'), minPercent: 0, tone: 'danger' },
  ],
};

export function libraryTemplate(id: string): EvaluationTemplate {
  return structuredClone(id === 'PHARMA_RM_STANDARD_100' ? PHARMA_RM_STANDARD_100 : BLANK);
}
