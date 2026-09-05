import {
  CommitData,
  ContributorData,
  IssueData,
  LanguageData,
  PullRequestData,
  ReadmeData,
  ReleaseData,
  RepositoryData,
} from '@/interfaces/repository.interface';

const GITHUB_API_BASE = 'https://api.github.com';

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
   * Fetch data from GitHub API
   * @param endpoint API endpoint path
   * @returns Promise with the response data
   * @throws GitHubApiError with the HTTP status on non-2xx responses
   */
  public async fetchEndpoint<T>(endpoint: string): Promise<T> {
    try {
      const headers = new Headers({ Accept: 'application/vnd.github+json' });

      // Add authorization if token is provided
      if (this.personalAccessToken) {
        headers.append('Authorization', `Bearer ${this.personalAccessToken}`);
      }

      const response = await fetch(
        `${GITHUB_API_BASE}/repos/${encodeURIComponent(this.username)}/${encodeURIComponent(this.repoName)}${endpoint}`,
        { headers }
      );

      if (!response.ok) {
        throw new GitHubApiError(
          response.status,
          errorMessageFor(response, Boolean(this.personalAccessToken))
        );
      }
      return (await response.json()) as T;
    } catch (error) {
      if (!(error instanceof GitHubApiError) || error.status !== 404) {
        console.error(
          `Error in API request: ${error instanceof Error ? error.message : 'Unknown error'}`
        );
      }
      throw error;
    }
  }

  /**
   * Fetch repository commits
   * @returns Promise with commits data
   */
  public async getCommits(): Promise<CommitData[]> {
    return this.fetchEndpoint<CommitData[]>('/commits?per_page=100');
  }

  /**
   * Fetch repository contributors
   * @returns Promise with contributors data
   */
  public async getContributors(): Promise<ContributorData[]> {
    return this.fetchEndpoint<ContributorData[]>('/contributors?per_page=100');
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
   * Fetch repository pull requests
   * @returns Promise with pull requests data
   */
  public async getPullRequests(): Promise<PullRequestData[]> {
    return this.fetchEndpoint<PullRequestData[]>('/pulls?state=all&per_page=100');
  }

  /**
   * Fetch README metadata
   * @returns Promise with README data, or null when the repository has no README
   */
  public async getReadme(): Promise<null | ReadmeData> {
    try {
      return await this.fetchEndpoint<ReadmeData>('/readme');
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
}

/**
 * Error raised for non-successful GitHub API responses
 */
export class GitHubApiError extends Error {
  public readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'GitHubApiError';
    this.status = status;
  }
}

/**
 * Build a user-friendly message for a failed response
 */
function errorMessageFor(response: Response, hasToken: boolean): string {
  const remaining = response.headers.get('X-RateLimit-Remaining');
  const isRateLimited = (response.status === 403 || response.status === 429) && remaining === '0';

  if (isRateLimited) {
    const reset = parseInt(response.headers.get('X-RateLimit-Reset') || '0', 10) * 1000;
    const minutes = Math.max(1, Math.round((reset - Date.now()) / 60000));
    const hint = hasToken ? '' : ' Add a GitHub token in the extension options to raise the limit.';
    return `GitHub API rate limit exceeded. The limit will reset in approximately ${minutes} minutes.${hint}`;
  }

  if (response.status === 401) {
    return 'Your GitHub token is invalid or expired. Update it in the extension options.';
  }

  if (response.status === 404) {
    return 'Repository not found or not accessible.';
  }

  return `API Error: ${response.status}`;
}
