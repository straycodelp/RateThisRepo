import { describe, expect, it } from 'vitest';

import { brandMarkSvg } from '@/ui/helpers/brand-logo';

describe('brandMarkSvg', () => {
  it('returns the mark as inline SVG at the requested size, hidden from assistive technology', () => {
    const svg = brandMarkSvg(20);
    expect(svg.startsWith('<svg')).toBe(true);
    expect(svg).toContain('width="20" height="20" aria-hidden="true"');
    expect(svg).not.toContain('width="128"');
  });
});
