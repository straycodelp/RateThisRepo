import { describe, expect, it } from 'vitest';

import { brandMarkSvg } from '@/ui/helpers/brand-logo';

describe('brandMarkSvg', () => {
  it('returns the mark as inline SVG at the requested size, hidden from assistive technology', () => {
    const svg = brandMarkSvg(20);
    expect(svg.startsWith('<svg')).toBe(true);
    expect(svg).toContain('width="20" height="20" aria-hidden="true"');
    expect(svg).not.toContain('width="128"');
  });

  it('inverts the colors: dark tile with yellow marks', () => {
    const svg = brandMarkSvg(48, true);
    expect(svg).toMatch(/<rect x="3" y="3"[^>]*fill="#1F2328"/);
    expect(svg).toContain('<g fill="#FFD400">');
  });
});
