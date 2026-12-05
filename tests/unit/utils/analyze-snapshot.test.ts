import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { type RepositorySnapshot } from '@/interfaces/snapshot.interface';
import { analyzeSnapshot, notRatedReason } from '@/utils/analyze-snapshot';

const load = (name: string): { recordedAt: string; repo: string; snapshot: RepositorySnapshot } =>
  JSON.parse(readFileSync(join(__dirname, '../golden/fixtures', `${name}.json`), 'utf-8'));

describe('analyzeSnapshot on forks', () => {
  it('does not rate a copy without commits of its own', () => {
    const { recordedAt, repo, snapshot } = load('facty-dev__express');
    const result = analyzeSnapshot(snapshot, repo, new Date(recordedAt));

    expect(result.score).toBe('N/A');
    expect(result.notRated).toMatch(/Copy of expressjs\/express/);
    expect(result.strengths).toEqual([]);
    expect(result.fork).toEqual({ aheadBy: 0, behindBy: 0, parent: 'expressjs/express' });
    const scored = result.categories.filter(c => c.score !== 'N/A').map(c => c.name);
    expect(scored).toEqual(['Popularity']);
  });

  it('rates a fork with commits of its own and names the original', () => {
    const { recordedAt, repo, snapshot } = load('dnSpyEx__dnSpy');
    const result = analyzeSnapshot(snapshot, repo, new Date(recordedAt));

    expect(Number.isFinite(parseFloat(result.score))).toBe(true);
    expect(result.notRated).toBeUndefined();
    expect(result.recommendations[0]).toMatch(/^ℹ️ Fork of dnSpy\/dnSpy: 745 commits ahead/);
  });

  it('treats an unknown comparison as a fork with commits of its own', () => {
    expect(notRatedReason({ aheadBy: null, behindBy: null, parent: 'a/b' })).toBeNull();
    expect(notRatedReason(undefined)).toBeNull();
  });
});
