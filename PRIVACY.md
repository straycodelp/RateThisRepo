# Privacy Policy for RateThisRepo

## What information do we collect?
RateThisRepo does not collect any personal information from users. The extension only accesses publicly available GitHub repository data.

## How do we use browser storage?
The extension uses your browser's extension storage to:
- Cache analysis results of repositories you've analyzed (up to 30 repositories, each kept for 6 hours); you can clear the cache from the options page
- Save your preferences (floating button, category weights, theme); your browser syncs them across your devices only if you use its sync feature
- Save the optional GitHub personal access token you enter in the options

## GitHub personal access token
Adding a token is optional. If you add one:
- It is stored only in your browser's local extension storage on this device and is never synced to other devices
- It is sent only to `api.github.com` (REST and GraphQL endpoints), as the authorization header of the requests made to analyze a repository
- It is read only by the extension's background script; it is not loaded into the scripts that run on github.com pages
- It is never shown in full in the extension's interface, and you can remove it at any time from the options page
- In Firefox, it is used only after you allow the extension to send authentication information; you can withdraw this permission at any time in about:addons

For public repositories a fine-grained token with read-only public access is enough; no additional permissions are needed.

## Do we share any data?
No. We do not transmit, share, or sell any data to third parties.

## GitHub API usage
When analyzing repositories, the extension makes requests to the GitHub API to retrieve repository data. These requests are made directly from your browser to GitHub's servers; no other server is involved.

## Changes to this policy
This privacy policy may be updated occasionally. Any changes will be posted to this page.

## Contact
For questions about this privacy policy, please open an issue in our GitHub repository.

Last updated: December 5, 2026