import logoSmallSvg from '../../../branding/logo-small.svg?raw';

/**
 * The RTR mark (the 16/32 px icon) as inline SVG markup.
 * Inline because the panel runs in GitHub pages, where extension images are not exposed.
 */
export function brandMarkSvg(size: number): string {
  return logoSmallSvg
    .trim()
    .replace('width="128" height="128"', `width="${size}" height="${size}" aria-hidden="true"`);
}
