## Summary

This PR documents Nyx's network behaviour: the full request inventory, what each service can infer, minimisation trade-offs, a prioritised backlog, and a draft user-facing disclosure. It also adds a real network capture from the local production build.

**Scope: `docs/privacy.md` only** (+131 / −35 against `main` at `16e8e8d`). No source file changes.

## The trustline code change is gone

The earlier draft of this branch changed `lib/stellar/trustline-preflight.ts` (3 insertions, 2 deletions, "use reserves module for trustline reserve constant"). That change is **not** in this PR. `lib/stellar/trustline-preflight.ts` is now byte-identical to `main`, and `components/HistoryList.tsx` was restored too. `git diff main...HEAD --stat` shows one file: `docs/privacy.md`.

## Live network capture (2026-12-20)

Run against the local production build (`NEXT_PUBLIC_STELLAR_NETWORK=testnet`, `npm run build && npm start`) in headless Chromium with real network access. No request mocks and no interception of Stellar traffic. One throwaway testnet wallet was created through the UI and funded with the in-app Friendbot button, then exercised in unlocked, hidden-tab, and locked states. The throwaway key is omitted on purpose; it holds testnet play money only.

| State / action                                    | Requests observed (abbreviated)                                                                                                                                                                                                                                     |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| First visit, no wallet stored                     | App document, `/_next/static/*` JS/CSS/fonts; 3× `POST https://soroban-testnet.stellar.org` (RPC health)                                                                                                                                                            |
| Create wallet → dashboard (unfunded, then funded) | `GET /accounts/{G…}` (404 first, 200 after funding), `GET /ledgers?order=desc&limit=1`, `GET /claimable_balances?claimant={G…}&limit=…`, `GET /accounts/{G…}/payments?limit=20&order=desc` (404 while unfunded), `GET /accounts/{G…}/operations?order=desc&limit=1` |
| Friendbot button (explicit click)                 | `GET https://friendbot.stellar.org/?addr={G…}`, then the account refresh above                                                                                                                                                                                      |
| Dashboard, idle 12s                               | `GET /accounts/{G…}/operations?order=asc&limit=20&cursor=…` about every 5s; `GET /accounts/{G…}` reconcile about every 30s; `GET /accounts/{G…}` + `/ledgers` on refresh                                                                                            |
| Trustlines, typed `USDC`                          | `GET /assets?asset_code=USDC&limit=200`, then 4 cursor pages `?asset_code=USDC&cursor=…&limit=…&order=asc`; watcher polls continued                                                                                                                                 |
| Send, Review payment                              | `GET /fee_stats`; watcher polls continued                                                                                                                                                                                                                           |
| Status, "Check Horizon" (explicit click)          | `GET /` on `horizon-testnet.stellar.org`                                                                                                                                                                                                                            |
| Hidden tab, 14s (real `visibilityState: hidden`)  | **No Horizon requests and no Soroban RPC requests.** Watcher and RPC badge paused, as designed                                                                                                                                                                      |
| Lock, then reload `/unlock`, 8s                   | **No Horizon requests.** 3× `POST https://soroban-testnet.stellar.org` (RPC health) about every 10s                                                                                                                                                                 |

Headers seen on the captured Horizon calls: `Cache-Control: no-cache, no-store, max-age=0`, and `Access-Control-Allow-Origin` echoing the app origin. The app document on the same build carries the full CSP from `next.config.mjs` and `Referrer-Policy: no-referrer`. No cookies were set by the app origin, and the served HTML references no third-party script or font.

### Capture limitations

- These flows were not exercised, because they need configured or third-party resources: send confirm (`POST /transactions`), trustline add/remove submit, SEP-0002 federation (`name*domain`), SEP-24 anchors, contract `Simulate`, StreamPay, market order book, and explorer links. Their rows come from code inspection.
- The capture ran behind the chat's hosting preview proxy, which injected its own Cloudflare beacon (`static.cloudflareinsights.com/beacon.min.js`, `POST /cdn-cgi/rum`). That script is not in the app's HTML, CSP, or build output, and the app origin's own headers block it. It is a proxy artefact and is excluded from the table.
- A maintainer should repeat the capture once on the deployed testnet URL, because deployed headers and hosting behaviour can differ from the local build.

## Reconciled inventory

The inventory was compiled by reading every network call site in `lib/`, `components/`, and `app/`. The capture changed these rows:

| Change | Detail |
| ------ | ------ |
| **Added: Soroban RPC health badge** | `Header` → `RpcHealthBadge` sends `getHealth`, `getLatestLedger`, `getNetwork` (3 POSTs, about every 10s while visible) on **every route, locked or unlocked**. It sends no account id, but a steady ~10s heartbeat identifies an open Nyx tab. |
| **Added: reserve lookup** | `WalletProvider` → `reserves.ts` calls `GET /ledgers?order=desc&limit=1` on unlock and every balance refresh. |
| **Added: claimable balances** | Dashboard panel calls `GET /claimable_balances?claimant={G…}&limit=…` — the account public key goes in the query string. |
| **Added: payment watcher (merged)** | `GET /accounts/{G…}/operations?order=desc&limit=1`, then `?order=asc&limit=20&cursor=…` about every 5s; `GET /accounts/{G…}` reconcile about every 30s. Pauses on `document.hidden`, stops on lock, one subscription per account+network, cursor kept in localStorage as `nyx.watcher.cursor.v1:<network>:<G…>`. |
| **Corrected: asset search** | One search fired five `/assets` requests (one first page plus four cursor pages), so the row now states pagination instead of a single call. |
| **Corrected: locked state** | Locked means no Horizon account, history, fee, asset, claimable-balance, or watch requests — but the RPC heartbeat still runs on `/unlock`. |
| **Corrected: background tab** | Watcher and RPC badge pause on `document.hidden`; measured zero requests in 14s. |
| **Added inference** | The RPC heartbeat shows session presence (IP, user-agent, start and end of a session) to the RPC operator without any account id, and can be correlated with Horizon requests from the same IP and time. |
| **Added backlog row (P0)** | "Stop the Soroban RPC heartbeat from locked and non-Soroban routes, or make it user-triggered/slower" — `components/RpcHealthBadge.tsx`, `lib/stellar/health.ts`. |

The inventory header now states `main` at `16e8e8d` (it said `069075c`). The backlog keeps its ten earlier rows and adds the P0 heartbeat row above.

## Signing

All three commits that this branch adds are signed with a key whose identity matches the author, and each carries a matching `Signed-off-by`:

| Commit | Signature | Signed-off-by |
| ------ | --------- | ------------- |
| `bf936a6` fix: use reserves module for trustline reserve constant | good | `Exo-nerate <davidoluwadamilare114@gmail.com>` |
| `f14e256` Merge branch 'main' into docs/issue-27-privacy-design | good | same |
| `4308ff2` docs(privacy): record the live network capture and reconcile the inventory | good | same |

The commit trees are unchanged from the previous tip, so the content of this PR is the same apart from the signatures and the sign-off lines. GitHub will still mark these commits as unverified until key `8DFAA265899E0DA3` is added to the account. The signatures themselves verify locally.

## Draft user-facing disclosure (needs maintainer approval)

Proposed placement: a "Privacy" card on `/status`, linked from the footer and the network banner, with the same copy in docs. Plain language, no claim of anonymity or unlinkability.

> **What Nyx shares**
>
> Nyx runs in your browser. There is no Nyx server, no account system, and no analytics. Your secret key and password are never sent anywhere.
>
> To do its job, Nyx talks directly from your browser to other services:
>
> - Stellar Horizon, to load your balances and history and to submit a payment after you confirm it. Horizon sees your account's public address, your IP address, and when you use Nyx.
> - Friendbot, only when you click the funding button (it sees your public address and IP).
> - Stellar's Soroban RPC to check network health from the header, and a test anchor when you use the anchor flow.
> - Soroban RPC for contract, stream, or swap features, only when you use them.
> - A domain you type for a federation name (`name*domain`), to ask that domain where the name points.
>
> These services can link requests that come from the same IP address or browser. Stellar accounts and transactions are public on the network. Nyx does not hide your IP address and does not make you anonymous. If you need to hide your IP from these services, use a VPN or Tor. You can also check what a running build talks to on this Status page.
>
> When Nyx is locked, it does not ask Horizon for your account.

**Approval needed:** a maintainer must confirm each sentence still matches the build, including the watcher and RPC-health requests, and that no sentence overstates protection. The copy is marked draft in `docs/privacy.md` and is not wired into the UI in this PR.

## How I checked it

- `git diff --stat main...HEAD` → `docs/privacy.md`, 131 insertions, 35 deletions.
- `git log --format='%h %G?'` → good signatures on the three branch commits; matching `Signed-off-by` trailers.
- Branch tree is identical to the previous tip `2201bb9`.
- CI `checks` job passed on the previous tip; it must run again on the rewritten commits after the force-push.
