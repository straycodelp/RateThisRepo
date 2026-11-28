import { describe, expect, it } from 'vitest';

import { isGitHubRepoUrl, parseRepoFromUrl } from '@/utils/github-url';

describe('parseRepoFromUrl', () => {
  it.each([
    ['https://github.com/facebook/react', 'facebook', 'react'],
    ['https://github.com/facebook/react/', 'facebook', 'react'],
    ['https://github.com/facebook/react/issues/123', 'facebook', 'react'],
    ['https://github.com/facebook/react/tree/main/packages', 'facebook', 'react'],
    ['https://github.com/vuejs/core?tab=readme#install', 'vuejs', 'core'],
    ['https://github.com/my-org/my.repo_name', 'my-org', 'my.repo_name'],
    ['https://www.github.com/owner/repo', 'owner', 'repo'],
  ])('parses %s', (url, username, repoName) => {
    expect(parseRepoFromUrl(url)).toEqual({ repoName, username });
  });

  it.each([
    'https://github.com/',
    'https://github.com/facebook',
    'https://github.com/settings/profile',
    'https://github.com/orgs/facebook/repositories',
    'https://github.com/features/copilot',
    'https://github.com/marketplace/actions',
    'https://github.com/topics/javascript',
    'https://github.com/notifications/beta',
    'https://github.com/search/advanced',
    'https://github.com/sponsors/someone',
    'https://github.com/users/someone/projects',
    'https://github.com/solutions/industry/healthcare',
    'https://github.com/resources/articles/ai',
    'https://github.com/copilot/c/123',
    'https://github.com/partners/overview',
    'https://github.com/models/catalog',
    'https://github.com/mcp/servers',
    'https://github.com/enterprises/acme/settings',
    'https://github.com/github-copilot/pro',
    'https://gist.github.com/user/abc123',
    'https://gitlab.com/owner/repo',
    'https://github.com.evil.com/owner/repo',
    'not a url',
    '',
  ])('rejects %s', url => {
    expect(parseRepoFromUrl(url)).toBeNull();
    expect(isGitHubRepoUrl(url)).toBe(false);
  });
});
