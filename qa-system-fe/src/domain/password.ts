/** QA-32: password policy, shared by the server (enforcement) and the UI (live checklist). */
export type PasswordCheck = 'length' | 'upper' | 'lower' | 'digit' | 'special' | 'username';

export const USERNAME_RE = /^[a-z0-9._-]{3,40}$/;
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 128;

export function checkPassword(password: string, username = ''): { ok: boolean; failed: PasswordCheck[] } {
  const failed: PasswordCheck[] = [];
  if (password.length < PASSWORD_MIN || password.length > PASSWORD_MAX) failed.push('length');
  if (!/[A-Z]/.test(password)) failed.push('upper');
  if (!/[a-z]/.test(password)) failed.push('lower');
  if (!/[0-9]/.test(password)) failed.push('digit');
  if (!/[^A-Za-z0-9]/.test(password)) failed.push('special');
  if (username && password.toLowerCase() === username.toLowerCase()) failed.push('username');
  return { ok: failed.length === 0, failed };
}

const UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const LOWER = 'abcdefghijkmnopqrstuvwxyz';
const DIGIT = '23456789';
const SPECIAL = '!@#$%^&*-_+=?';

/** Unbiased random integer in [0, n) from crypto.getRandomValues. */
function randomInt(n: number): number {
  const limit = Math.floor(0x100000000 / n) * n;
  const buf = new Uint32Array(1);
  for (;;) {
    crypto.getRandomValues(buf);
    if (buf[0]! < limit) return buf[0]! % n;
  }
}
const pick = (set: string) => set[randomInt(set.length)]!;

/** A random 14-character password that meets the policy (QA-36 temporary password). */
export function generatePassword(): string {
  const all = UPPER + LOWER + DIGIT + SPECIAL;
  const chars = [pick(UPPER), pick(LOWER), pick(DIGIT), pick(SPECIAL)];
  while (chars.length < 14) chars.push(pick(all));
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j]!, chars[i]!];
  }
  return chars.join('');
}
