// @vitest-environment jsdom
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider, useTranslation } from 'react-i18next';
import { afterEach, describe, expect, it } from 'vitest';
import i18n, { localText, setLanguage, useLang } from '@/i18n';

function Switcher() {
  const { t } = useTranslation();
  const lang = useLang();
  return (
    <button onClick={() => void setLanguage(lang === 'en' ? 'ar' : 'en')}>
      {t('nav.dashboard')}
    </button>
  );
}

afterEach(async () => {
  await act(async () => {
    await setLanguage('en');
  });
});

describe('language switch', () => {
  it('flips dir and lang on <html> and translates', async () => {
    const user = userEvent.setup();
    render(
      <I18nextProvider i18n={i18n}>
        <Switcher />
      </I18nextProvider>,
    );
    expect(document.documentElement.dir).toBe('ltr');
    expect(screen.getByRole('button')).toHaveTextContent('Dashboard');
    await user.click(screen.getByRole('button'));
    expect(document.documentElement.dir).toBe('rtl');
    expect(document.documentElement.lang).toBe('ar');
    expect(screen.getByRole('button')).toHaveTextContent('لوحة المعلومات');
    await user.click(screen.getByRole('button'));
    expect(document.documentElement.dir).toBe('ltr');
  });

  it('picks the company text for the current language', () => {
    expect(localText({ en: 'Approved', ar: 'مقبول' }, 'ar')).toBe('مقبول');
    expect(localText({ en: 'Approved', ar: '' }, 'ar')).toBe('Approved');
  });
});
