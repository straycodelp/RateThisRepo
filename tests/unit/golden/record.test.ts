/**
 * Records real repository snapshots for the golden scoring tests.
 * Skipped unless RTR_RECORD=1. With RTR_TOKEN set, data comes from GraphQL.
 *
 *   RTR_RECORD=1 RTR_TOKEN=... pnpm exec vitest run tests/unit/golden/record.test.ts
 *   (RTR_ONLY=owner/repo,... records only those repositories)
 *
 * Contributor logins are anonymized (bots excepted): only the counts are scored.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { type ContributorData } from '@/interfaces/repository.interface';
import { type RepositorySnapshot } from '@/interfaces/snapshot.interface';
import { RepositoryAnalyzer } from '@/utils/repository-analyzer';

import repos from './repos.json';

const FIXTURES = join(__dirname, 'fixtures');

const anonymous = (list: ContributorData[] | null | undefined): ContributorData[] | null =>
  list?.map((c, i) => ({
    contributions: c.contributions,
    id: i + 1,
    login: c.login.endsWith('[bot]') ? c.login : `contributor-${i + 1}`,
  })) ?? null;

export function anonymize(snapshot: RepositorySnapshot): RepositorySnapshot {
  const { forkOf } = snapshot;
  return {
    ...snapshot,
    contributors: anonymous(snapshot.contributors),
    ...(forkOf ? { forkOf: { ...forkOf, contributors: anonymous(forkOf.contributors) } } : {}),
  };
}

describe.skipIf(!process.env.RTR_RECORD)('record golden fixtures', () => {
  mkdirSync(FIXTURES, { recursive: true });

  // RTR_ONLY=owner/repo,owner/repo records only those (the others keep their data)
  const only = process.env.RTR_ONLY?.split(',');
  for (const { kind, repo } of repos.filter(r => !only || only.includes(r.repo))) {
    it(`records ${repo}`, { timeout: 60_000 }, async () => {
      const [owner, name] = repo.split('/') as [string, string];
      const now = new Date();
      const analyzer = new RepositoryAnalyzer(owner, name, process.env.RTR_TOKEN ?? null);
      const snapshot = anonymize(await analyzer.fetchSnapshot(now));
      const fixture = { kind, recordedAt: now.toISOString(), repo, snapshot };
      writeFileSync(
        join(FIXTURES, `${owner}__${name}.json`),
        `${JSON.stringify(fixture, null, 2)}\n`
      );
      expect(snapshot.repo.createdAt).toBeTruthy();
    });
  }
});
