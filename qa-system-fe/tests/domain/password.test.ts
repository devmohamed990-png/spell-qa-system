import { describe, expect, it } from 'vitest';
import { checkPassword, generatePassword, USERNAME_RE } from '../../src/domain/password';

describe('QA-32: password policy', () => {
  it('accepts a strong password', () => {
    expect(checkPassword('Str0ng!Sample', 'admin')).toEqual({ ok: true, failed: [] });
  });
  it('reports every failed check', () => {
    expect(checkPassword('abc').failed).toEqual(['length', 'upper', 'digit', 'special']);
    expect(checkPassword('ABCDEFGH1!').failed).toEqual(['lower']);
    expect(checkPassword('Abcdefgh!').failed).toEqual(['digit']);
    expect(checkPassword('Abcdefgh1').failed).toEqual(['special']);
    expect(checkPassword('Aa1!' + 'x'.repeat(130)).failed).toEqual(['length']);
  });
  it('rejects a password equal to the username (case-insensitive)', () => {
    expect(checkPassword('Admin@123', 'admin@123').failed).toEqual(['username']);
  });
  it('generatePassword gives 14 characters that meet the policy, different each time', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 50; i++) {
      const p = generatePassword();
      expect(p).toHaveLength(14);
      expect(checkPassword(p, 'user').ok).toBe(true);
      seen.add(p);
    }
    expect(seen.size).toBe(50);
  });
  it('QA-35: username format', () => {
    expect(USERNAME_RE.test('nadia.farouk')).toBe(true);
    for (const bad of ['ab', 'Upper', 'has space', 'a'.repeat(41), 'x@y']) expect(USERNAME_RE.test(bad)).toBe(false);
  });
});
