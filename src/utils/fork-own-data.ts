import { type ContributorData } from '@/interfaces/repository.interface';
import { type ForkInfo, type RepositorySnapshot } from '@/interfaces/snapshot.interface';

/**
 * Share of the fork's own commits (aheadBy) that its own contributors must account
 * for. Below it the original rewrote its history (spredfast/lodash: 25 of 1,181),
 * so the count difference does not identify the fork's contributors.
 */
const OWN_COMMITS_MIN_SHARE = 0.5;

/** Whether two homepages are the same site (scheme, www, case and trailing slash ignored) */
export function sameSite(a: null | string | undefined, b: null | string | undefined): boolean {
  const normalize = (url: null | string | undefined): string =>
    (url ?? '')
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, '')
      .replace(/^www\./, '')
      .replace(/\/+$/, '');
  const left = normalize(a);
  return left !== '' && left === normalize(b);
}

/**
 * A fork with commits of its own is scored on its own data: the contributors to
 * its own commits rather than the original's whole history, and a documentation
 * site only if it is not the original's. Copies without commits of their own are
 * not rated (see notRatedReason); older snapshots without these data are left as is.
 */
export function withForkOwnData(s: RepositorySnapshot): RepositorySnapshot {
  const { forkOf } = s;
  if (!forkOf || forkOf.aheadBy === 0 || forkOf.contributors === undefined) return s;

  const inheritedSite = sameSite(s.repo.homepage, s.repo.parent?.homepage);
  const contributors = reliableOwnContributors(forkOf);
  return {
    ...s,
    contributors: contributors ?? [],
    forkContributors: contributors ? 'own' : 'unknown',
    repo: inheritedSite ? { ...s.repo, hasWebsite: false, homepage: '' } : s.repo,
  };
}

/** The fork's own contributors, or null when they do not account for its own commits */
function reliableOwnContributors(forkOf: ForkInfo): ContributorData[] | null {
  const { aheadBy, contributors } = forkOf;
  if (!contributors) return null;
  if (aheadBy === null) return contributors;
  const found = contributors.reduce((sum, c) => sum + c.contributions, 0);
  return found >= aheadBy * OWN_COMMITS_MIN_SHARE ? contributors : null;
}
