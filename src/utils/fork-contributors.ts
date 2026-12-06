import { type ContributorData } from '@/interfaces/repository.interface';

/**
 * Contributors to a fork's own commits: each author's commits in the fork minus
 * their commits in the original. Both lists cover the whole history (top 100 by
 * commits), as for any other repository, so forks and originals are measured alike.
 * Commits of the original made after the fork was created can hide a few own
 * commits of the same author; authors absent from the original's list count fully.
 * @param fork Contributors of the fork
 * @param parent Contributors of the original
 * @returns Authors with commits of their own, most active first
 */
export function ownContributors(
  fork: ContributorData[],
  parent: ContributorData[]
): ContributorData[] {
  const upstream = new Map(parent.map(c => [c.login, c.contributions]));
  return fork
    .map(c => ({ ...c, contributions: c.contributions - (upstream.get(c.login) ?? 0) }))
    .filter(c => c.contributions > 0)
    .sort((a, b) => b.contributions - a.contributions);
}
