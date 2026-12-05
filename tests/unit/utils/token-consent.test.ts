import { describe, expect, it, vi } from 'vitest';

import {
  type ConsentPermissions,
  hasTokenConsent,
  requestTokenConsent,
} from '@/utils/token-consent';

const permissions = (granted: boolean): ConsentPermissions => ({
  contains: vi.fn().mockResolvedValue(granted),
  request: vi.fn().mockResolvedValue(granted),
});

describe('token consent', () => {
  it('needs no consent outside Firefox', async () => {
    const api = permissions(false);
    expect(await requestTokenConsent(false, api)).toBe(true);
    expect(await hasTokenConsent(false, api)).toBe(true);
    expect(api.request).not.toHaveBeenCalled();
    expect(api.contains).not.toHaveBeenCalled();
  });

  it('asks Firefox for the authenticationInfo data collection permission', async () => {
    const api = permissions(true);
    expect(await requestTokenConsent(true, api)).toBe(true);
    expect(api.request).toHaveBeenCalledWith({ data_collection: ['authenticationInfo'] });
  });

  it('reports a declined or revoked consent', async () => {
    const api = permissions(false);
    expect(await requestTokenConsent(true, api)).toBe(false);
    expect(await hasTokenConsent(true, api)).toBe(false);
  });

  it('treats an unsupported permissions API as no consent', async () => {
    const api: ConsentPermissions = {
      contains: vi.fn().mockRejectedValue(new Error('Unknown key data_collection')),
      request: vi.fn(),
    };
    expect(await hasTokenConsent(true, api)).toBe(false);
  });
});
