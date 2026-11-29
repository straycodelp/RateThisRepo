import logoSmallSvg from '../../../branding/logo-small.svg?raw';

/**
 * The RTR mark (the 16/32 px icon) as inline SVG markup.
 * Inline because the panel runs in GitHub pages, where extension images are not exposed.
 */
export function brandMarkSvg(size: number, inverted = false): string {
  const svg = logoSmallSvg
    .trim()
    .replace('width="128" height="128"', `width="${size}" height="${size}" aria-hidden="true"`);
  // Inverted: dark tile with yellow marks
  return inverted
    ? svg
        .replace('fill="#FFD400"', 'fill="@tile@"')
        .replace('<g fill="#1F2328">', '<g fill="#FFD400">')
        .replace('fill="@tile@"', 'fill="#1F2328"')
    : svg;
}
