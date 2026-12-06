/**
 * Golden scoring tests on recorded real repositories (see record.test.ts).
 * Each repository's score, categories, indicators and insights are compared with
 * the stored summary: a scoring change shows here as a readable diff. After an
 * intended change, review the diff and update with `vitest run -u`.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { type RepositorySnapshot } from '@/interfaces/snapshot.interface';
import { analyzeSnapshot } from '@/utils/analyze-snapshot';

interface Fixture {
  kind: string;
  recordedAt: string;
  repo: string;
  snapshot: RepositorySnapshot;
}

const FIXTURES = join(__dirname, 'fixtures');

const fixtures: Fixture[] = readdirSync(FIXTURES)
  .filter(file => file.endsWith('.json'))
  .sort()
  .map(file => JSON.parse(readFileSync(join(FIXTURES, file), 'utf-8')) as Fixture);

/** The parts of a result a user sees, without locale-dependent dates */
export function summarize(fixture: Fixture): Record<string, unknown> {
  const result = analyzeSnapshot(fixture.snapshot, fixture.repo, new Date(fixture.recordedAt));
  return {
    categories: Object.fromEntries(result.categories.map(c => [c.name, c.score])),
    inactivityFactor: result.inactivityFactor,
    indicators: {
      active: result.isActive,
      community: result.hasCommunity,
      documented: result.isWellDocumented,
      maintained: result.isWellMaintained,
      popular: result.isPopular,
    },
    kind: fixture.kind,
    recommendations: result.recommendations,
    score: result.score,
    strengths: result.strengths,
  };
}

describe('golden scores of real repositories', () => {
  it('has recorded fixtures', () => {
    expect(fixtures.length).toBeGreaterThan(0);
  });

  for (const fixture of fixtures) {
    it(fixture.repo, () => {
      expect(summarize(fixture)).toMatchSnapshot();
    });
  }
});
