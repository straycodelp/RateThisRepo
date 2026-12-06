import { describe, expect, it } from 'vitest';

import { ownContributors } from '@/utils/fork-contributors';

const person = (login: string, contributions: number, id = 1) => ({ contributions, id, login });

describe('ownContributors', () => {
  it("keeps each author's commits made in the fork only, most active first", () => {
    expect(
      ownContributors(
        [person('upstream', 500), person('maintainer', 40), person('both', 30)],
        [person('upstream', 500), person('both', 10)]
      )
    ).toEqual([person('maintainer', 40), person('both', 20)]);
  });

  it('drops authors whose commits are all in the original, or more there', () => {
    expect(ownContributors([person('a', 5)], [person('a', 9)])).toEqual([]);
  });
});
