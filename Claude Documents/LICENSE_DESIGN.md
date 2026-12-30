# Spell QA: License activation (design)

| Item | Value |
|---|---|
| Date | 2026-12-30 |
| Planned by | Claude Opus 5.5 |
| Implemented by | Sonnet 5.5 agents F (server + data) and G (UI) in parallel |
| User request | "Add activation such as the ERP system with the private key" |
| Reference | Smart Inventory ERP `backend/.../license/{LicenseVerifier,LicenseService,LicenseFilter,LicenseController}.java`; HR System `hr-system-fe/src/features/license/{LicenseGate,LicenseCard,LicenseExpiryBanner}.tsx` (HR-ADR-008) |
| BRD | v0.4: BR-029..BR-031, R-21..R-24 |

## 1. Decisions
| Id | Decision |
|---|---|
| D-26 | Same license scheme as the ERP, HR System and Employee Portal: key = `base64url(JSON {d, n, i, e}) "." base64url(Ed25519 signature)`, where `d` = installation ID, `n` = licensee, `i` = issue date, `e` = expiry date or null (perpetual). The app contains only the shared Spell **public** key `m0F2kjWEY0fUYhtW8yDUCkWTiGRXkHBn0R1YTAzH+rQ=` (raw 32-byte Ed25519, base64), compiled in and not configurable |
| D-27 | **The private key never enters this project** (code, config, docs, data, tests, git). Keys are issued on the vendor machine with Spell's existing tool `ERP System\Inventory Management\mobile_flutter\tool\license\keygen.mjs issue <installationId> --name "<licensee>" [--expires YYYY-MM-DD]` (or the License Admin phone app), which holds the private key in its own `.private` folder |
| D-28 | Installation ID `QA-XXXX-XXXX-XXXX-XXXX` (alphabet `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`, crypto-random), created once and stored with the key in git-ignored `data/license.json` |
| D-29 | One license per installation (covers all company workspaces). Without a valid license every `/api/*` call except `GET /api/license` and `POST /api/license/activate` returns 403 `LICENSE_REQUIRED`, including sign-in, as in the ERP |
| D-30 | While unlicensed anyone may activate (only a key signed for this installation is accepted). Replacing a valid license (renewal) needs a signed-in platform admin. A license works until the end of its expiry day (server local date) |
| D-31 | Tests use a test key pair generated at test time and injected into the plugin factory (`jsonFileStore({ dataDir, licensePublicKey })`); the production config never passes it, so production always uses the compiled-in key. There is no bypass switch |

## 2. Rules (business-rules.md QA-40..QA-44)
| Id | Rule |
|---|---|
| QA-40 | A key is valid only if the signature verifies with the Spell public key, the payload has string `d`, `n`, `i` (and `e` string or null), `d` equals this installation ID, and today ≤ `e`. Failures: `LICENSE_INVALID`, `LICENSE_OTHER_INSTALLATION`, `LICENSE_EXPIRED` (422 on activate) |
| QA-41 | Status: `MISSING` (no key), `INVALID`, `OTHER_INSTALLATION`, `EXPIRED`, or licensed with licensee, issued, expires (or perpetual) and days left |
| QA-42 | Unlicensed: all API calls except the two license endpoints → 403 `LICENSE_REQUIRED`; the UI shows only the activation screen |
| QA-43 | Activation while licensed: platform admin only (403 otherwise); stores `activatedAt` and `activatedBy` |
| QA-44 | Expiry warning: from 30 days before expiry, platform admins see a banner with days left; expired → back to the activation screen |

## 3. API (Vite plugin, `server/license.ts`)
| Method | Path | Who | Result |
|---|---|---|---|
| GET | `/api/license` | anyone | `{ installationId, licensed, failure: 'MISSING'\|'INVALID'\|'OTHER_INSTALLATION'\|'EXPIRED'\|null, licensee, issued, expires, daysLeft }` |
| POST | `/api/license/activate` | anyone while unlicensed; platform admin when licensed | body `{ key }` (whitespace stripped) → status; 422 `LICENSE_INVALID` / `LICENSE_OTHER_INSTALLATION` / `LICENSE_EXPIRED`; 403 `FORBIDDEN` |
The license check runs before the auth and data routes. Keys are never logged.

## 4. Client
Hooks (`@/data/hooks`): `useLicense()` (key `['license']`), `useActivateLicense()` (invalidates `['license']`, `['auth','me']`). A 403 `LICENSE_REQUIRED` from any request invalidates `['license']`.
UI (ported from the HR System):
- **LicenseGate** wraps the router: while `licensed === false` it shows a full-screen activation page in the brand style. It shows the Spell lockup, the installation ID with a copy button, "Send this ID to Spell Software to receive your license key", a key textarea, an Activate button, translated failures, and the current failure (expired with the date, other installation).
- **Platform → License** (`/platform/license`, platform admin): a LicenseCard with status, licensee, issued, expires or "Perpetual", days left, installation ID with copy, and a "Replace license" dialog.
- **LicenseExpiryBanner** in the shell for platform admins when ≤ 30 days are left.
- en + ar for everything.

## 5. Issuing a key (vendor, outside this project)
1. The customer's admin opens the app; the activation screen shows `QA-XXXX-XXXX-XXXX-XXXX`.
2. On the vendor machine: `node keygen.mjs issue QA-XXXX-XXXX-XXXX-XXXX --name "ADWIA Pharmaceuticals" --expires 2027-12-31`.
3. The admin pastes the printed key and clicks Activate.
Renewal: issue a new key for the same ID; a platform admin replaces it under Platform → License.
