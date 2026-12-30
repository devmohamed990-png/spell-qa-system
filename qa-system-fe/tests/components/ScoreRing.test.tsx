// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CompletenessMeter, ScoreRing } from '@/components/ui';

describe('ScoreRing', () => {
  it('exposes the value as a meter and fills the arc proportionally', () => {
    render(<ScoreRing value={75} tone="success" size={100} stroke={10} label="Score" />);
    const meter = screen.getByRole('meter', { name: 'Score' });
    expect(meter).toHaveAttribute('aria-valuenow', '75');
    const arc = screen.getByTestId('score-ring-arc');
    const r = (100 - 10) / 2;
    const c = 2 * Math.PI * r;
    expect(Number(arc.getAttribute('stroke-dashoffset'))).toBeCloseTo(c * 0.25, 4);
    expect(arc.getAttribute('stroke')).toBe('var(--success)');
  });

  it('clamps out-of-range values', () => {
    render(<ScoreRing value={140} />);
    expect(screen.getByRole('meter')).toHaveAttribute('aria-valuenow', '100');
  });

  it('CompletenessMeter shows done/total', () => {
    render(<CompletenessMeter done={3} total={5} />);
    expect(screen.getByText('3/5')).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '3');
  });
});
