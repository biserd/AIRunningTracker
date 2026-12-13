# Connect search data to aitracker-main

The web server runs inside the Cloudflare Worker’s container. Codex connectors and browser sign-ins are not credentials the scheduled job can use. Run the one-time setup on your own computer. Never post the JSON, an authorization code, login, password or refresh token in chat, screenshots or an issue.

**Production handoff (2026-12-13):** DataForSEO API authentication was verified via User Data, and its encrypted Worker binding was confirmed following deploy. The scheduled ranked-keyword request is separate and billable. Search Console is not connected yet. To add just Google, follow step 1, then use your own downloaded Desktop client file in the following commands. Skip step 2. Reauthorize in your browser for each invocation. The second command updates the production Worker after preflight; use it only if the first succeeds. It leaves DataForSEO intact.

```powershell
node scripts/connect-search.mjs --google "C:\Private\desktop-client.json"
node scripts/connect-search.mjs --google "C:\Private\desktop-client.json" --apply
```

## 1. Google (read-only)

1. Confirm the account sees **aitracker.run** as a **Domain** property in [Search Console](https://search.google.com/search-console). An https-only URL prefix is not the same property.
2. In [Google Cloud](https://console.cloud.google.com/apis/library/searchconsole.googleapis.com), select a dedicated project and enable **Google Search Console API**. Configure the app name, support contact and audience in [Google Auth Platform](https://console.cloud.google.com/auth/overview). Use Internal if this is an eligible Workspace project and the Search Console user is in that organization. Otherwise use External and add the authorized account as a test user during setup.
3. In Data Access request only `https://www.googleapis.com/auth/webmasters.readonly`. For a durable external connection finish Google's publishing/verification steps as applicable **before** issuing the long-lived token. External apps left in Testing issue [refresh tokens that expire after seven days](https://developers.google.com/identity/protocols/oauth2#expiration) for this scope. After changing publishing status, authorize again.
4. In [Clients](https://console.cloud.google.com/auth/clients) choose Create client → Desktop app. Download its JSON to a private folder **outside the repository**. This is a [desktop OAuth flow](https://developers.google.com/identity/protocols/oauth2/native-app), not a service account, web client, or a callback on aitracker.run. Do not register a public redirect.

## 2. DataForSEO

Use the [API Access dashboard](https://app.dataforseo.com/api-access) to obtain the API login and **API password**, not your dashboard password. The setup helper checks [User Data](https://docs.dataforseo.com/v3/appendix/user_data/) without buying keywords. The scheduled Monday [US organic ranked keywords request](https://docs.dataforseo.com/v3/dataforseo_labs/google/ranked_keywords/live/) is billable. Confirm API access and sufficient funds before enabling it.

## 3. Run locally

Use a private interactive terminal in the repository root (Node 22+; install pinned dependencies at the root and in apps/api-cloudflare if missing). Keep your desktop JSON secure. Replace the example file path:

```powershell
node scripts/connect-search.mjs --google "C:\Private\desktop-client.json" --dataforseo
```

Open the terminal's one-use localhost link on **that computer** within four minutes. Choose the Search Console account and approve read-only access. Return to the terminal. Both DataForSEO entries are hidden; press Enter after each. This default run verifies a real token refresh, reads at most one Search Console page row, checks DataForSEO authentication, and discards credentials without publishing anything. You can also check either service individually by omitting the other flag.

## 4. Apply only when ready to change the production Worker

Use the existing Cloudflare account with permission to edit **aitracker-main**. First confirm the reviewed container and Worker changes have been released together. The following is **not** a local dry run. [Wrangler secret bulk](https://developers.cloudflare.com/workers/wrangler/commands/workers/#secret-bulk) changes the Worker version; allow for a one-time container restart. Do not use a split traffic rollout with two versions controlling the same singleton.

```powershell
node apps/api-cloudflare/node_modules/wrangler/bin/wrangler.js whoami
node scripts/connect-search.mjs --google "C:\Private\desktop-client.json" --dataforseo --apply
```

If needed run Wrangler `login` first. Repeat the approval. Only after all requested preflight checks pass does the script send encrypted Worker secrets via standard input. It never prints the values, writes a secrets file, or puts a password on a command line. It checks for the existing transport binding and confirms binding names afterward. The Google flags set `SEO_GOOGLE_CLIENT_ID`, `SEO_GOOGLE_CLIENT_SECRET`, `SEO_GOOGLE_REFRESH_TOKEN`; the DataForSEO flag sets `SEO_DATAFORSEO_AUTH` (base64 of API login:API password without “Basic ”). Never store these as plaintext vars. Running with a single provider leaves the other provider unchanged. If a request fails, check binding names in Workers & Pages → aitracker-main → Settings → Variables and Secrets before retrying.

## 5. Verify and rotate

Use an authenticated admin request to `GET /api/admin/seo/status`. `configured` means names are present, not authorization. `recentChecks` must show **ok** after scheduled work: Monday 06:00 New York for both; Wednesday 06:00 and Friday 06:00 for Search Console only. Empty means a successful read without eligible rows; not-configured, 401/403, quota or refresh errors are not zero traffic. Check the Domain property and audience if Google fails. Confirm API credentials, restrictions, allowance and status codes if DataForSEO fails. A held editorial task is not proof of a provider failure. Repeat the per-provider --apply command to rotate. To disable, remove only that provider’s secrets in Worker settings, revoke the corresponding authorization with the provider, and confirm the next status. No new cron or database is needed.
