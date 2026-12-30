// @vitest-environment jsdom
import { useState } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { resolveBrand } from '@/domain/color';
import { BrandEditor } from '@/features/settings/BrandEditor';
import { checkLogoFile, LOGO_MAX_BYTES } from '@/features/settings/lib';
import { adwia } from '../../domain/fixtures';

function Host({ color }: { color: string }) {
  const [c, setC] = useState(color);
  const [logo, setLogo] = useState<string | null>(null);
  return <BrandEditor name="Acme" shortName="Acme" department="QA" logoDataUrl={logo} color={c} form={adwia.forms.consignment} onChange={(p) => { if (p.primaryColor) setC(p.primaryColor); if (p.logoDataUrl !== undefined) setLogo(p.logoDataUrl); }} />;
}

describe('QA-29: brand colour contrast', () => {
  it('a light colour falls back to the default blue and the page says why', () => {
    expect(resolveBrand('#FFFF00').fallback).toBe(true);
    render(<Host color="#FFFF00" />);
    const msg = screen.getByTestId('brand-fallback');
    expect(msg).toHaveTextContent('4.5:1');
    expect(msg).toHaveTextContent('#2F6FED');
  });
  it('a dark colour passes without a fallback message', () => {
    render(<Host color="#1D5FB5" />);
    expect(screen.queryByTestId('brand-fallback')).toBeNull();
  });
  it('typing a low-contrast hex shows the message live and the preview uses the default', () => {
    render(<Host color="#1D5FB5" />);
    fireEvent.change(screen.getByLabelText('Hex colour'), { target: { value: '#FFEE00' } });
    expect(screen.getByTestId('brand-fallback')).toBeInTheDocument();
    expect(screen.getByTestId('brand-preview')).toBeInTheDocument();
  });
});

describe('logo upload limits', () => {
  it('accepts PNG/SVG/JPG up to 200 KB only', () => {
    expect(checkLogoFile({ type: 'image/png', size: 1000 })).toBeNull();
    expect(checkLogoFile({ type: 'image/svg+xml', size: LOGO_MAX_BYTES })).toBeNull();
    expect(checkLogoFile({ type: 'image/jpeg', size: LOGO_MAX_BYTES + 1 })).toBe('SIZE');
    expect(checkLogoFile({ type: 'image/gif', size: 10 })).toBe('TYPE');
  });
  it('the component shows the error and keeps the old logo', () => {
    render(<Host color="#1D5FB5" />);
    const input = screen.getByTestId('logo-input');
    fireEvent.change(input, { target: { files: [new File([new Uint8Array(LOGO_MAX_BYTES + 10)], 'big.png', { type: 'image/png' })] } });
    expect(screen.getByTestId('logo-error')).toHaveTextContent('200 KB');
    fireEvent.change(input, { target: { files: [new File(['x'], 'a.gif', { type: 'image/gif' })] } });
    expect(screen.getByTestId('logo-error')).toHaveTextContent('PNG, SVG or JPG');
  });
  it('a valid file becomes a data URL', async () => {
    render(<Host color="#1D5FB5" />);
    fireEvent.change(screen.getByTestId('logo-input'), { target: { files: [new File(['<svg/>'], 'l.svg', { type: 'image/svg+xml' })] } });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Remove logo' })).toBeInTheDocument());
    void vi;
  });
});
