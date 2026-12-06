import { describe, expect, it, vi } from 'vitest';

import { fetchForkDetails, type ForkRefs } from '@/utils/fork-graphql';
import { GitHubApiError } from '@/utils/github-api';
import { GraphqlResponseError } from '@/utils/graphql-snapshot';

const refs: ForkRefs = {
  branch: 'master',
  name: 'dnSpy',
  owner: 'dnSpyEx',
  parent: { defaultBranch: 'master', fullName: 'dnSpy/dnSpy' },
};

const answer = (body: unknown, status = 200) =>
  vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status }));

const fork = {
  codeOfConduct: null,
  contributingGuidelines: { url: 'https://github.com/x/y/blob/main/CONTRIBUTING.md' },
  issueTemplates: [],
  pullRequestTemplates: [{ filename: 'PULL_REQUEST_TEMPLATE.md' }],
};

describe('fetchForkDetails', () => {
  it('returns the divergence and the contributor files of the fork', async () => {
    const fetchFn = answer({
      data: {
        fork,
        parent: {
          ref: {
            compare: { aheadBy: 745, behindBy: 0 },
          },
        },
      },
    });

    const details = await fetchForkDetails(refs, 'token', fetchFn);

    expect(details.aheadBy).toBe(745);
    expect(details.behindBy).toBe(0);
    expect(details.community).toEqual({
      codeOfConduct: false,
      contributing: true,
      issueTemplate: false,
      pullRequestTemplate: true,
    });
    const request = JSON.parse(String(fetchFn.mock.calls[0]?.[1]?.body)) as {
      variables: Record<string, string>;
    };
    expect(request.variables).toMatchObject({
      head: 'dnSpyEx:master',
      parentBranch: 'master',
      parentName: 'dnSpy',
      parentOwner: 'dnSpy',
    });
  });

  it('fails as a GraphQL error when the branches cannot be compared', async () => {
    const fetchFn = answer({ data: { fork, parent: { ref: null } } });
    await expect(fetchForkDetails(refs, 'token', fetchFn)).rejects.toBeInstanceOf(
      GraphqlResponseError
    );
  });

  it('reports GraphQL errors', async () => {
    const fetchFn = answer({ errors: [{ message: 'Something went wrong' }] });
    await expect(fetchForkDetails(refs, 'token', fetchFn)).rejects.toThrow('Something went wrong');
  });

  it('surfaces HTTP errors', async () => {
    const fetchFn = answer({ message: 'Bad credentials' }, 401);
    await expect(fetchForkDetails(refs, 'token', fetchFn)).rejects.toBeInstanceOf(GitHubApiError);
  });
});
