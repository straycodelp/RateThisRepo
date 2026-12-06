import {
  type CommitData,
  type ContributorData,
  type IssueData,
  type LanguageData,
  type PullRequestData,
  type ReleaseData,
  type RepositoryData,
} from '@/interfaces/repository.interface';
import { type CommunityFiles } from '@/interfaces/snapshot.interface';

import { countFromPagedResponse } from './github-pagination';
import { countReadmeWords, hasDeprecationNotice } from './readme-text';

export const GITHUB_API_BASE = 'https://api.github.com';

/** The fields of GET /repos/{owner}/{repo}/community/profile that are read */
interface CommunityProfile {
  files?: Record<string, unknown>;
  health_percentage?: null | number;
}

/**
 * GitHubAPI class for handling GitHub API requests
 */
export class GitHubAPI {
  private personalAccessToken: null | string;
  private repoName: string;
  private username: string;

  constructor(username: string, repoName: string, token: null | string = null) {
    this.username = username;
    this.repoName = repoName;
    this.personalAccessToken = token;
  }

  /**
   * How far this repository's branch has diverged from another repository's branch
   * (both in the same fork network). One request: the commit list is not needed.
   * @param base "owner/repo" of the original repository
   * @param baseBranch Branch of the original
   * @param headBranch Branch of this repository
   */
  public async compareWith(
    base: string,
    baseBranch: string,
    headBranch: string
  ): Promise<{ aheadBy: number; behindBy: number }> {
    const [baseOwner = '', baseRepo = ''] = base.split('/');
    const range = `${encodeURIComponent(baseBranch)}...${encodeURIComponent(this.username)}:${encodeURIComponent(headBranch)}`;
    const url = `${GITHUB_API_BASE}/repos/${encodeURIComponent(baseOwner)}/${encodeURIComponent(baseRepo)}/compare/${range}?per_page=1`;
    const body = (await (await this.request(url)).json()) as {
      ahead_by?: unknown;
      behind_by?: unknown;
    };
    if (typeof body.ahead_by !== 'number' || typeof body.behind_by !== 'number') {
      throw new GitHubApiError(200, 'Unexpected compare response');
    }
    return { aheadBy: body.ahead_by, behindBy: body.behind_by };
  }

  /**
   * Exact number of commits on the default branch since a date.
   * One request: with one commit per page, the last page number is the count.
   */
  public async countCommitsSince(since: Date): Promise<number> {
    const params = new URLSearchParams({ per_page: '1', since: since.toISOString() });
    try {
      const response = await this.request(`${this.repoUrl()}/commits?${params}`);
      const page = (await response.json()) as unknown[];
      return countFromPagedResponse(response.headers.get('Link'), page.length);
    } catch (error) {
      // 409 Conflict: the repository is empty
      if (error instanceof GitHubApiError && error.status === 409) return 0;
      throw error;
    }
  }

  /**
   * Fetch data from GitHub API
   * @param endpoint API endpoint path
   * @returns Promise with the response data (null for 204 No Content)
   * @throws GitHubApiError with the HTTP status on non-2xx responses
   */
  public async fetchEndpoint<T>(endpoint: string): Promise<T> {
    const response = await this.request(`${this.repoUrl()}${endpoint}`);
    // e.g. /contributors of an empty repository
    if (response.status === 204) return null as T;
    return (await response.json()) as T;
  }

  /**
   * Contributor documentation from GitHub's community profile
   * @returns The files present, or null when GitHub does not compute the profile (forks)
   */
  public async getCommunityFiles(): Promise<CommunityFiles | null> {
    let profile: CommunityProfile | null;
    try {
      profile = await this.fetchEndpoint<CommunityProfile>('/community/profile');
    } catch (error) {
      // Not computed for this repository (forks): unknown, not a failure
      if (error instanceof GitHubApiError && error.status === 404) return null;
      throw error;
    }
    if (!profile || profile.health_percentage === null || profile.health_percentage === undefined) {
      return null;
    }
    const files = profile.files ?? {};
    return {
      codeOfConduct: Boolean(files.code_of_conduct ?? files.code_of_conduct_file),
      contributing: Boolean(files.contributing),
      issueTemplate: Boolean(files.issue_template),
      pullRequestTemplate: Boolean(files.pull_request_template),
    };
  }

  /**
   * Fetch repository contributors
   * @returns Contributors (empty for empty repositories), or null when GitHub
   *   refuses to list them because the repository history is too large
   */
  public async getContributors(): Promise<ContributorData[] | null> {
    try {
      return (
        (await this.fetchEndpoint<ContributorData[] | null>('/contributors?per_page=100')) ?? []
      );
    } catch (error) {
      // Only this answer means "too large"; other 403s (SSO, abuse limits) are failures
      const tooLarge =
        error instanceof GitHubApiError &&
        !error.isRateLimit &&
        (error.status === 403 || error.status === 422) &&
        /too large/i.test(error.detail);
      if (tooLarge) return null;
      throw error;
    }
  }

  /**
   * Fetch repository issues
   * @returns Promise with issues data
   */
  public async getIssues(): Promise<IssueData[]> {
    return this.fetchEndpoint<IssueData[]>('/issues?state=all&per_page=100');
  }

  /**
   * Fetch repository languages
   * @returns Promise with languages data
   */
  public async getLanguages(): Promise<LanguageData> {
    return this.fetchEndpoint<LanguageData>('/languages');
  }

  /**
   * Date of the latest commit on the default branch
   * @returns ISO date, or null for an empty repository
   */
  public async getLatestCommitDate(): Promise<null | string> {
    try {
      const commits = await this.fetchEndpoint<CommitData[] | null>('/commits?per_page=1');
      const commit = commits?.[0]?.commit as
        undefined | { author?: { date?: string }; committer?: { date?: string } };
      return commit?.committer?.date ?? commit?.author?.date ?? null;
    } catch (error) {
      // 409 Conflict: the repository is empty
      if (error instanceof GitHubApiError && error.status === 409) return null;
      throw error;
    }
  }

  /**
   * Fetch repository pull requests
   * @returns Promise with pull requests data
   */
  public async getPullRequests(): Promise<PullRequestData[]> {
    return this.fetchEndpoint<PullRequestData[]>('/pulls?state=all&per_page=100');
  }

  /**
   * Fetch the README as text (one request, as for its metadata)
   * @returns Its size in bytes and words of prose, or null when there is no README
   */
  public async getReadme(): Promise<null | {
    deprecated: boolean;
    size: number;
    words: number;
  }> {
    try {
      const response = await this.request(
        `${this.repoUrl()}/readme`,
        'application/vnd.github.raw+json'
      );
      const text = await response.text();
      return {
        deprecated: hasDeprecationNotice(text),
        size: new TextEncoder().encode(text).length,
        words: countReadmeWords(text),
      };
    } catch (error) {
      if (error instanceof GitHubApiError && error.status === 404) {
        return null;
      }
      throw error;
    }
  }

  /**
   * Fetch repository releases
   * @returns Promise with releases data
   */
  public async getReleases(): Promise<ReleaseData[]> {
    return this.fetchEndpoint<ReleaseData[]>('/releases?per_page=100');
  }

  /**
   * Fetch repository data
   * @returns Promise with repository data
   */
  public async getRepositoryData(): Promise<RepositoryData> {
    return this.fetchEndpoint<RepositoryData>('');
  }

  /**
   * Exact number of issues or pull requests matching a search
   * (works without a token, within the separate search rate limit)
   * @param fullName Canonical "owner/repo" (searches do not follow renames)
   * @param qualifiers e.g. "is:issue is:closed"
   * @throws GitHubApiError when the search fails or returns incomplete results
   */
  public async searchIssueCount(fullName: string, qualifiers: string): Promise<number> {
    const params = new URLSearchParams({ per_page: '1', q: `repo:${fullName} ${qualifiers}` });
    const response = await this.request(`${GITHUB_API_BASE}/search/issues?${params}`);
    const body = (await response.json()) as { incomplete_results?: boolean; total_count?: number };

    if (body.incomplete_results || typeof body.total_count !== 'number') {
      throw new GitHubApiError(response.status, 'Search results were incomplete');
    }
    return body.total_count;
  }

  private repoUrl(): string {
    return `${GITHUB_API_BASE}/repos/${encodeURIComponent(this.username)}/${encodeURIComponent(this.repoName)}`;
  }

  /** GET a GitHub API URL with the standard headers; throws on non-2xx responses */
  private async request(url: string, accept = 'application/vnd.github+json'): Promise<Response> {
    const headers = new Headers({ Accept: accept });
    if (this.personalAccessToken) {
      headers.append('Authorization', `Bearer ${this.personalAccessToken}`);
    }

    const response = await fetch(url, { headers });
    if (!response.ok) {
      throw errorFromResponse(
        response,
        Boolean(this.personalAccessToken),
        await bodyMessage(response)
      );
    }
    return response;
  }
}

/**
 * Error raised for non-successful GitHub API responses
 */
export class GitHubApiError extends Error {
  /** GitHub's own message from the response body, if any */
  public readonly detail: string;
  /** True when the request was rejected because a rate limit is exhausted */
  public readonly isRateLimit: boolean;
  public readonly status: number;

  constructor(status: number, message: string, isRateLimit = false, detail = '') {
    super(message);
    this.name = 'GitHubApiError';
    this.status = status;
    this.isRateLimit = isRateLimit;
    this.detail = detail;
  }
}

/** Build the error for a failed response */
export function errorFromResponse(
  response: Response,
  hasToken: boolean,
  detail = ''
): GitHubApiError {
  return new GitHubApiError(
    response.status,
    errorMessageFor(response, hasToken),
    isRateLimited(response),
    detail
  );
}

/**
 * Build a user-friendly message for a failed response
 */
export function errorMessageFor(response: Response, hasToken: boolean): string {
  const retryAfter = parseInt(response.headers.get('Retry-After') || '', 10);
  if (isRateLimited(response) && Number.isFinite(retryAfter)) {
    const minutes = Math.max(1, Math.ceil(retryAfter / 60));
    return `GitHub is limiting requests. Try again in about ${minutes} minute${minutes === 1 ? '' : 's'}.`;
  }

  if (isRateLimited(response)) {
    const reset = parseInt(response.headers.get('X-RateLimit-Reset') || '0', 10) * 1000;
    const minutes = Math.max(1, Math.round((reset - Date.now()) / 60000));
    const hint = hasToken ? '' : ' Add a GitHub token in the extension options to raise the limit.';
    return `GitHub API rate limit exceeded. The limit will reset in approximately ${minutes} minutes.${hint}`;
  }

  if (response.status === 401) {
    return 'Your GitHub token is invalid or expired. Update it in the extension options.';
  }

  if (response.status === 404) {
    return hasToken
      ? 'Repository not found or not accessible.'
      : 'Repository not found or not accessible. If it is private, add a GitHub token with access to it in the extension options.';
  }

  return `API Error: ${response.status}`;
}

/** The "message" field of a GitHub error body, or '' when absent or unreadable */
async function bodyMessage(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { message?: unknown };
    return typeof body.message === 'string' ? body.message : '';
  } catch {
    return '';
  }
}

/** Primary limit (no requests left) or secondary limit (Retry-After), as GitHub documents them */
function isRateLimited(response: Response): boolean {
  if (response.status !== 403 && response.status !== 429) return false;
  return (
    response.status === 429 ||
    response.headers.get('X-RateLimit-Remaining') === '0' ||
    response.headers.has('Retry-After')
  );
}
