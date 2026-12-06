import { type CommunityFiles } from '@/interfaces/snapshot.interface';

import { errorFromResponse, GITHUB_API_BASE } from './github-api';
import { GraphqlResponseError } from './graphql-snapshot';

/**
 * A fork's own data, in one GraphQL request (token required): how far it has diverged
 * from the original, and its files for contributors, which the REST community
 * profile does not report for forks.
 */
export const FORK_QUERY = `query ForkDetails($parentOwner: String!, $parentName: String!, $parentBranch: String!, $head: String!, $owner: String!, $name: String!) {
  parent: repository(owner: $parentOwner, name: $parentName) {
    ref(qualifiedName: $parentBranch) {
      compare(headRef: $head) { aheadBy behindBy }
    }
  }
  fork: repository(owner: $owner, name: $name) {
    contributingGuidelines { url }
    codeOfConduct { key }
    issueTemplates { name }
    pullRequestTemplates { filename }
  }
}`;

export interface ForkDetails {
  aheadBy: number;
  behindBy: number;
  community: CommunityFiles;
}

export interface ForkRefs {
  /** Default branch of the fork */
  branch: string;
  name: string;
  owner: string;
  parent: { defaultBranch: string; fullName: string };
}

interface ForkBody {
  data?: {
    fork?: null | {
      codeOfConduct: null | object;
      contributingGuidelines: null | object;
      issueTemplates: null | unknown[];
      pullRequestTemplates: null | unknown[];
    };
    parent?: null | {
      ref: null | { compare: null | { aheadBy: number; behindBy: number } };
    };
  };
  errors?: Array<{ message?: string }>;
}

/**
 * Fetch a fork's divergence and contributor files
 * @throws GitHubApiError for HTTP errors
 * @throws GraphqlResponseError when GitHub cannot compare the branches or answers unexpectedly
 */
export async function fetchForkDetails(
  refs: ForkRefs,
  token: string,
  fetchFn: typeof fetch = fetch
): Promise<ForkDetails> {
  const [parentOwner = '', parentName = ''] = refs.parent.fullName.split('/');
  const response = await fetchFn(`${GITHUB_API_BASE}/graphql`, {
    body: JSON.stringify({
      query: FORK_QUERY,
      variables: {
        head: `${refs.owner}:${refs.branch}`,
        name: refs.name,
        owner: refs.owner,
        parentBranch: refs.parent.defaultBranch,
        parentName,
        parentOwner,
      },
    }),
    headers: new Headers({ Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }),
    method: 'POST',
  });
  if (!response.ok) throw errorFromResponse(response, true);

  const body = (await response.json()) as ForkBody;
  if (body.errors?.length) {
    throw new GraphqlResponseError(body.errors.map(e => e.message).join('; '));
  }
  const compare = body.data?.parent?.ref?.compare;
  const fork = body.data?.fork;
  if (typeof compare?.aheadBy !== 'number' || typeof compare.behindBy !== 'number' || !fork) {
    throw new GraphqlResponseError('Unexpected fork comparison response');
  }

  return {
    aheadBy: compare.aheadBy,
    behindBy: compare.behindBy,
    community: {
      codeOfConduct: fork.codeOfConduct !== null,
      contributing: fork.contributingGuidelines !== null,
      issueTemplate: (fork.issueTemplates?.length ?? 0) > 0,
      pullRequestTemplate: (fork.pullRequestTemplates?.length ?? 0) > 0,
    },
  };
}
