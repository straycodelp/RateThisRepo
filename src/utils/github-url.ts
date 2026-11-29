/**
 * Helpers to recognise GitHub repository URLs.
 * Shared by the content script and the popup so both agree on what a repo page is.
 */

export interface RepoInfo {
  repoName: string;
  username: string;
}

const GITHUB_HOSTS = new Set(['github.com', 'www.github.com']);

/**
 * First path segments that belong to GitHub itself, not to a user or organization.
 * (GitHub forbids these as account names.)
 */
const RESERVED_OWNERS = new Set([
  'about',
  'accessibility',
  'account',
  'achievements',
  'apps',
  'codespaces',
  'collections',
  'contact',
  'copilot',
  'customer-stories',
  'dashboard',
  'education',
  'enterprise',
  'enterprises',
  'events',
  'explore',
  'features',
  'git-guides',
  'github-copilot',
  'home',
  'issues',
  'join',
  'login',
  'logout',
  'marketplace',
  'mcp',
  'mobile',
  'models',
  'new',
  'nonprofit',
  'notifications',
  'organizations',
  'orgs',
  'partners',
  'premium-support',
  'pricing',
  'pulls',
  'readme',
  'resources',
  'search',
  'security',
  'sessions',
  'settings',
  'signup',
  'site',
  'sitemap',
  'solutions',
  'sponsors',
  'stars',
  'team',
  'topics',
  'trending',
  'users',
  'why-github',
]);

/** GitHub owner names: alphanumeric and single hyphens, max 39 chars */
const OWNER_PATTERN = /^[a-z\d](?:[a-z\d-]{0,38})$/i;
/** Repository names: letters, digits, '.', '-' and '_' */
const REPO_PATTERN = /^[\w.-]{1,100}$/;

/** Whether the URL points to a GitHub repository page */
export function isGitHubRepoUrl(url: string): boolean {
  return parseRepoFromUrl(url) !== null;
}

/**
 * Extract owner and repository from a GitHub URL
 * @returns The repository info, or null if the URL is not a repository page
 */
export function parseRepoFromUrl(url: string): null | RepoInfo {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }

  if (!GITHUB_HOSTS.has(parsed.hostname.toLowerCase())) return null;

  const [owner, repo] = parsed.pathname.split('/').filter(Boolean);
  if (!owner || !repo) return null;
  if (RESERVED_OWNERS.has(owner.toLowerCase())) return null;
  if (!OWNER_PATTERN.test(owner) || !REPO_PATTERN.test(repo)) return null;
  if (repo === '.' || repo === '..') return null;

  return { repoName: repo, username: owner };
}
