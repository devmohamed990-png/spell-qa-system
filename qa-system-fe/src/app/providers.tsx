import { useState, type ReactNode } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { I18nextProvider } from 'react-i18next';
import { BrowserRouter } from 'react-router-dom';
import { createQueryClient } from '@/data/queryClient';
import i18n from '@/i18n';
import { ToastProvider } from '@/components/ui/Toast';
import { LicenseGate } from '@/features/license/LicenseGate';
import { AuthProvider } from './auth';
import { ThemeProvider } from './theme';

export function AppProviders({ children }: { children: ReactNode }) {
  const [client] = useState(createQueryClient);
  return (
    <QueryClientProvider client={client}>
      <I18nextProvider i18n={i18n}>
        <ThemeProvider>
          <ToastProvider>
            <BrowserRouter>
              <LicenseGate>
                <AuthProvider>{children}</AuthProvider>
              </LicenseGate>
            </BrowserRouter>
          </ToastProvider>
        </ThemeProvider>
      </I18nextProvider>
    </QueryClientProvider>
  );
}
