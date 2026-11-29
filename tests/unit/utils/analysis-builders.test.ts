import { describe, expect, it } from 'vitest';

import { isWellMaintained } from '@/utils/analysis-builders';

describe('isWellMaintained', () => {
  it('averages the rates that could be measured', () => {
    expect(isWellMaintained('80.00', '30.00')).toBe(true);
    expect(isWellMaintained('40.00', '50.00')).toBe(false);
  });

  it('uses the merge rate alone when issues are disabled', () => {
    expect(isWellMaintained('N/A', '75.00')).toBe(true);
    expect(isWellMaintained('N/A', '20.00')).toBe(false);
  });

  it('is false when nothing could be measured', () => {
    expect(isWellMaintained('N/A', 'N/A')).toBe(false);
  });
});
