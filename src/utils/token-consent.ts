/**
 * Firefox asks the user before an extension sends authentication data to a server.
 * The manifest declares the GitHub token as optional "authenticationInfo": the token
 * is used only while the user has granted it. Other browsers have no such consent.
 */

/** The subset of the permissions API used here (data_collection is Firefox-only) */
export interface ConsentPermissions {
  contains(permissions: { data_collection: string[] }): Promise<boolean>;
  request(permissions: { data_collection: string[] }): Promise<boolean>;
}

const TOKEN_CONSENT = { data_collection: ['authenticationInfo'] };

const browserPermissions = (): ConsentPermissions =>
  browser.permissions as unknown as ConsentPermissions;

/** Whether the token may be sent; false when the user declined or revoked consent */
export async function hasTokenConsent(
  isFirefox: boolean = import.meta.env.FIREFOX,
  permissions?: ConsentPermissions
): Promise<boolean> {
  if (!isFirefox) return true;
  try {
    return await (permissions ?? browserPermissions()).contains(TOKEN_CONSENT);
  } catch {
    // Unknown key on an unsupported version: never send the token without consent
    return false;
  }
}

/**
 * Ask for consent to send the token. Firefox accepts the request only inside a
 * user-action handler: call it synchronously, before any await in that handler.
 */
export function requestTokenConsent(
  isFirefox: boolean = import.meta.env.FIREFOX,
  permissions?: ConsentPermissions
): Promise<boolean> {
  if (!isFirefox) return Promise.resolve(true);
  return (permissions ?? browserPermissions()).request(TOKEN_CONSENT);
}
