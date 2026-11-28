import { describe, expect, it } from 'vitest';

import { maskToken, validateGithubToken } from '@/utils/github-token';

const classic = `ghp_${'a1B2'.repeat(9)}`; // 36 chars after prefix
const fineGrained = `github_pat_${'A'.repeat(22)}_${'b'.repeat(59)}`;
const legacy = 'f'.repeat(40);

describe('validateGithubToken', () => {
  it.each([classic, fineGrained, legacy])('accepts %s', token => {
    expect(validateGithubToken(token)).toEqual({ ok: true, token });
  });

  it('trims surrounding whitespace', () => {
    expect(validateGithubToken(`  ${classic}\n`)).toEqual({ ok: true, token: classic });
  });

  it('treats an empty value as "no token"', () => {
    expect(validateGithubToken('   ')).toEqual({ ok: true, token: null });
  });

  it.each([
    'not-a-token',
    'ghp_short',
    `Bearer ${classic}`,
    `${classic} extra`,
    `ghx_${'a'.repeat(36)}`,
  ])('rejects %s', token => {
    const result = validateGithubToken(token);
    expect(result.ok).toBe(false);
  });
});

describe('maskToken', () => {
  it('only reveals the prefix and the last 4 characters', () => {
    expect(maskToken(classic)).toBe(`ghp_…${classic.slice(-4)}`);
    expect(maskToken(legacy)).toBe('…ffff');
  });
});
