/**
 * Validation helpers for GitHub personal access tokens.
 * The token itself is never logged; use maskToken() when it must be displayed.
 */

export type TokenValidation = { error: string; ok: false } | { ok: true; token: null | string };

/**
 * Known token formats:
 * - classic and app tokens: ghp_/gho_/ghu_/ghs_/ghr_ followed by 36+ alphanumerics
 * - fine-grained tokens: github_pat_ followed by alphanumerics and underscores
 * - legacy tokens: 40 hexadecimal characters
 */
const TOKEN_PATTERNS = [
  /^gh[pousr]_[A-Za-z0-9]{36,251}$/,
  /^github_pat_[A-Za-z0-9_]{22,244}$/,
  /^[a-f0-9]{40}$/,
];

const PREFIX_PATTERN = /^(gh[pousr]_|github_pat_)/;

/** Show only the token prefix and its last 4 characters */
export function maskToken(token: string): string {
  const prefix = token.match(PREFIX_PATTERN)?.[0] ?? '';
  return `${prefix}…${token.slice(-4)}`;
}

/**
 * Validate a token entered by the user.
 * An empty value is valid and means "no token".
 */
export function validateGithubToken(input: string): TokenValidation {
  const token = input.trim();
  if (token === '') return { ok: true, token: null };

  if (!TOKEN_PATTERNS.some(pattern => pattern.test(token))) {
    return {
      error:
        'This does not look like a GitHub token. Paste a classic (ghp_…) or fine-grained (github_pat_…) personal access token.',
      ok: false,
    };
  }

  return { ok: true, token };
}
