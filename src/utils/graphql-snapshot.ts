import { type ContributorData } from '@/interfaces/repository.interface';
import { type CommunityFiles, type RepositorySnapshot } from '@/interfaces/snapshot.interface';

import { errorFromResponse, GITHUB_API_BASE, GitHubApiError } from './github-api';
import { formatPercentage } from './repository-metrics';

/**
 * GraphQL access to repository data. Requires a token: the GraphQL API does
 * not accept anonymous requests. One query returns exact repository-wide
 * totals that the REST API can only estimate from 100-item pages.
 */

export const REPOSITORY_QUERY = `query RepositoryAnalysis($owner: String!, $name: String!, $since: GitTimestamp!) {
  repository(owner: $owner, name: $name) {
    description
    stargazerCount
    forkCount
    watchers { totalCount }
    createdAt
    pushedAt
    isArchived
    isFork
    hasWikiEnabled
    hasIssuesEnabled
    homepageUrl
    licenseInfo { name }
    openIssues: issues(states: OPEN) { totalCount }
    closedIssues: issues(states: CLOSED) { totalCount }
    openPRs: pullRequests(states: OPEN) { totalCount }
    closedPRs: pullRequests(states: CLOSED) { totalCount }
    mergedPRs: pullRequests(states: MERGED) { totalCount }
    releases(first: 100, orderBy: { field: CREATED_AT, direction: DESC }) {
      totalCount
      nodes { publishedAt isDraft }
    }
    languages(first: 20, orderBy: { field: SIZE, direction: DESC }) {
      edges { size node { name } }
    }
    defaultBranchRef {
      name
      target { ... on Commit { committedDate history(since: $since) { totalCount } } }
    }
    parent { nameWithOwner homepageUrl defaultBranchRef { name } }
  }
}`;

/** Data that GraphQL cannot provide and is fetched from REST */
export interface GraphqlExtras {
  /** Contributor documentation (null: unknown; optional for callers without it) */
  community?: CommunityFiles | null;
  /** null when GitHub refuses to list them */
  contributors: ContributorData[] | null;
  readme: null | { deprecated?: boolean; size: number; words?: number };
}

/** Shape of `data.repository` returned by REPOSITORY_QUERY */
export interface GraphqlRepository {
  closedIssues: Count;
  /** Closed without merging */
  closedPRs: Count;
  createdAt: string;
  /** null for empty repositories */
  defaultBranchRef: null | {
    name?: string;
    target: null | { committedDate?: string; history?: Count };
  };
  description: null | string;
  forkCount: number;
  /** Optional: absent from responses recorded before it was queried */
  hasIssuesEnabled?: boolean;
  hasWikiEnabled: boolean;
  homepageUrl: null | string;
  isArchived: boolean;
  isFork: boolean;
  languages: { edges: Array<{ node: { name: string }; size: number }> };
  licenseInfo: null | { name: string };
  mergedPRs: Count;
  openIssues: Count;
  openPRs: Count;
  /** Forks only (optional: absent from responses recorded before it was queried) */
  parent?: null | {
    defaultBranchRef: null | { name: string };
    /** Optional: absent from responses recorded before it was queried */
    homepageUrl?: null | string;
    nameWithOwner: string;
  };
  /** null for repositories that were never pushed to */
  pushedAt: null | string;
  releases: Count & { nodes: Array<{ isDraft: boolean; publishedAt: null | string }> };
  stargazerCount: number;
  watchers: Count;
}

interface Count {
  totalCount: number;
}

interface GraphqlBody {
  data?: { repository?: unknown };
  errors?: Array<{ message?: string; type?: string }>;
}

/** GraphQL answered, but not with the data we expect (schema change, partial failure) */
export class GraphqlResponseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GraphqlResponseError';
  }
}

/**
 * Run REPOSITORY_QUERY
 * @throws GitHubApiError for HTTP errors and missing repositories
 * @throws GraphqlResponseError for other GraphQL errors or unexpected data
 */
export async function fetchGraphqlRepository(
  owner: string,
  name: string,
  token: string,
  since: Date,
  fetchFn: typeof fetch = fetch
): Promise<GraphqlRepository> {
  const response = await fetchFn(`${GITHUB_API_BASE}/graphql`, {
    body: JSON.stringify({
      query: REPOSITORY_QUERY,
      variables: { name, owner, since: since.toISOString() },
    }),
    headers: new Headers({
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    }),
    method: 'POST',
  });

  if (!response.ok) {
    throw errorFromResponse(response, true);
  }

  const body = (await response.json()) as GraphqlBody;

  if (body.errors?.some(e => e.type === 'NOT_FOUND') || body.data?.repository === null) {
    throw new GitHubApiError(404, 'Repository not found or not accessible.');
  }
  if (body.errors?.length) {
    throw new GraphqlResponseError(body.errors.map(e => e.message).join('; '));
  }
  if (!isGraphqlRepository(body.data?.repository)) {
    throw new GraphqlResponseError('Unexpected GraphQL response shape');
  }

  return body.data.repository as GraphqlRepository;
}

/** Build a snapshot from the GraphQL repository and the REST extras */
export function snapshotFromGraphql(
  repo: GraphqlRepository,
  extras: GraphqlExtras
): RepositorySnapshot {
  const openIssues = repo.openIssues.totalCount;
  const closedIssues = repo.closedIssues.totalCount;
  const merged = repo.mergedPRs.totalCount;
  const closedPRs = repo.closedPRs.totalCount + merged;

  return {
    community: extras.community,
    contributors: extras.contributors,
    issues: {
      closed: closedIssues,
      exact: true,
      open: openIssues,
      resolutionRate: formatPercentage(closedIssues, openIssues + closedIssues),
    },
    languages: Object.fromEntries(repo.languages.edges.map(e => [e.node.name, e.size])),
    pullRequests: {
      closed: closedPRs,
      exact: true,
      mergeRate: formatPercentage(merged, closedPRs),
      open: repo.openPRs.totalCount,
    },
    readme: extras.readme,
    recentCommits: repo.defaultBranchRef?.target?.history?.totalCount ?? 0,
    releases: {
      publishedDates: repo.releases.nodes
        .filter(r => !r.isDraft)
        .map(r => r.publishedAt)
        .filter((date): date is string => typeof date === 'string'),
      total: repo.releases.totalCount,
    },
    repo: {
      archived: repo.isArchived,
      createdAt: repo.createdAt,
      defaultBranch: repo.defaultBranchRef?.name,
      description: repo.description,
      fork: repo.isFork,
      forks: repo.forkCount,
      hasIssues: repo.hasIssuesEnabled !== false,
      hasWebsite: (repo.homepageUrl ?? '').length > 0,
      hasWiki: repo.hasWikiEnabled,
      homepage: repo.homepageUrl,
      lastCommitAt: repo.defaultBranchRef?.target?.committedDate ?? null,
      licenseName: repo.licenseInfo?.name ?? null,
      parent: repo.parent?.defaultBranchRef
        ? {
            defaultBranch: repo.parent.defaultBranchRef.name,
            fullName: repo.parent.nameWithOwner,
            homepage: repo.parent.homepageUrl ?? null,
          }
        : undefined,
      // Never pushed (empty repository): fall back to the creation date
      pushedAt: repo.pushedAt ?? repo.createdAt,
      stars: repo.stargazerCount,
      watchers: repo.watchers.totalCount,
    },
    source: 'graphql',
  };
}

const hasCount = (value: unknown): boolean =>
  typeof (value as Count | undefined)?.totalCount === 'number';

/** Minimal structural check: enough to map the fields we read */
function isGraphqlRepository(value: unknown): value is GraphqlRepository {
  if (typeof value !== 'object' || value === null) return false;
  const repo = value as Record<string, unknown>;
  return (
    typeof repo.stargazerCount === 'number' &&
    typeof repo.forkCount === 'number' &&
    typeof repo.createdAt === 'string' &&
    ['openIssues', 'closedIssues', 'openPRs', 'closedPRs', 'mergedPRs', 'watchers'].every(key =>
      hasCount(repo[key])
    ) &&
    hasCount(repo.releases) &&
    Array.isArray((repo.releases as { nodes?: unknown }).nodes) &&
    Array.isArray((repo.languages as undefined | { edges?: unknown })?.edges)
  );
}
