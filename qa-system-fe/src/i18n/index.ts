import i18n from 'i18next';
import { initReactI18next, useTranslation } from 'react-i18next';
import type { I18nText } from '@/domain/schemas';

export type Lang = 'en' | 'ar';
export const LANGS: readonly Lang[] = ['en', 'ar'] as const;
const LANG_KEY = 'qa.lang';

const modules = import.meta.glob('./locales/*/*.json', { eager: true, import: 'default' }) as Record<
  string,
  Record<string, unknown>
>;

const resources: Record<string, Record<string, Record<string, unknown>>> = {};
for (const [path, json] of Object.entries(modules)) {
  const m = /\.\/locales\/([^/]+)\/([^/]+)\.json$/.exec(path);
  if (!m) continue;
  const [, lng, ns] = m as unknown as [string, string, string];
  (resources[lng] ??= {})[ns] = json;
}
const namespaces = Array.from(new Set(Object.values(resources).flatMap((r) => Object.keys(r))));

export const dirOf = (lang: string): 'rtl' | 'ltr' => (lang === 'ar' ? 'rtl' : 'ltr');

export function applyDocumentLang(lang: string): void {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = lang;
  document.documentElement.dir = dirOf(lang);
}

function storedLang(): Lang {
  try {
    return localStorage.getItem(LANG_KEY) === 'ar' ? 'ar' : 'en';
  } catch {
    return 'en';
  }
}

if (!i18n.isInitialized) {
  void i18n.use(initReactI18next).init({
    resources,
    lng: storedLang(),
    fallbackLng: 'en',
    ns: namespaces,
    defaultNS: 'common',
    interpolation: { escapeValue: false },
    returnNull: false,
  });
}
i18n.on('languageChanged', applyDocumentLang);
applyDocumentLang(i18n.language);

/** Switch language, flip `dir` and remember the choice (UI preference only). */
export async function setLanguage(lang: Lang): Promise<void> {
  await i18n.changeLanguage(lang);
  try {
    localStorage.setItem(LANG_KEY, lang);
  } catch {
    /* preference not persisted */
  }
}

/** Company / template texts are `{ en, ar }` objects. */
export function localText(text: I18nText | null | undefined, lang: string): string {
  if (!text) return '';
  return (lang === 'ar' ? text.ar || text.en : text.en || text.ar) ?? '';
}

export function useLocalText(): (text: I18nText | null | undefined) => string {
  const { i18n: inst } = useTranslation();
  return (text) => localText(text, inst.language);
}

export function useLang(): Lang {
  const { i18n: inst } = useTranslation();
  return inst.language === 'ar' ? 'ar' : 'en';
}

/** Dates are dd/MM/yyyy with Latin digits in both languages. */
export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
}

export default i18n;
