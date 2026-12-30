# Spell QA (qa-system-fe) v0.1.0

Supplier Quality Intelligence: raw-material consignment evaluation and supplier performance for any company (multi-company workspaces). One React project, **no separate backend, no database**. All business data is saved as **JSON files** in `data/`.

> The MVP is not a validated GxP record system (no audit trail or e-signatures, R-12).

## Run
```
npm install
npm run dev          # http://localhost:5180
npm test             # Vitest
npm run typecheck && npm run lint
npm run build && npm run preview   # preview also serves /api/data
```
Node 22. Static hosting without Node is not supported (the file store is a Vite plugin).

## Data folder
| Path | Content | Git |
|---|---|---|
| `data/seed/platform.json`, `data/seed/<company>/*.json` | pristine seeds (ADWIA from the workbook, synthetic Nova Labs, demo users) | committed |
| `data/seed/credentials.json` | bootstrap admin password (scrypt hash only) | committed |
| `data/platform.json` | companies index and users: profile + memberships, never passwords (live) | ignored |
| `data/credentials.json` | password hashes, lockout counters (live) | ignored |
| `data/companies/<companyId>/{company,consignments,suppliers,evaluations,repeat-groups}.json` | live company data | ignored |

On first start missing live files are copied from the seed. Writes are atomic (tmp + rename), pretty-printed, validated with the shared zod schemas and versioned with `revision` (a stale write returns 409 `STALE_REVISION`). Data survives a reload, another browser and a restart. Delete `data/companies` and `data/platform.json` (or use Settings > Data > Reset) to return to the seeds.

API (`server/json-file-store.ts`, `server/auth.ts`): `GET/PUT /api/data/platform`, `GET/PUT /api/data/companies/:id/:collection`, `POST /api/data/companies`, `GET .../export`, `POST .../import`, `POST .../reset`.

## Sign-in and users
Open the app and sign in. **Bootstrap administrator: username `admin`, password `Aa@11223344`.** This password is in the project documentation, so **change it (user menu > Change password) before the app is used by anyone else** (open question Q11). The demo users (`nadia.farouk`, `omar.hassan`, `mona.adel`, `karim.nabil`) have no password and cannot sign in until the administrator sets one.

- The administrator (platform admin) opens **Platform > Users** to create users (username, name, title, temporary password, companies and roles), change roles, activate or deactivate users, unlock a locked account and **set a user's password**. A temporary password (typed or generated, shown once) forces that user to choose their own password at the next sign-in; setting it also ends the user's open sessions.
- A company's QA manager can change the roles of members of that company in Settings > Users (never the last QA manager). Passwords are set by the administrator only.
- Password policy: 8 to 128 characters with upper case, lower case, digit and special character, and not equal to the username. 5 wrong passwords lock the account for 15 minutes. Sessions end after 8 hours without activity or when the dev server restarts (except remembered sessions).
- "Remember me" at sign-in keeps the session for 30 days (absolute, survives a server restart; stored hashed in `data/sessions.json`, git-ignored); otherwise the session ends with the browser or after 8 hours idle.
- Passwords are stored as scrypt hashes in `data/credentials.json` (git-ignored); the browser never receives them. The session is an HttpOnly, SameSite=Strict cookie `qa_session`.
- **Forgotten administrator password:** stop the dev server, open `data/credentials.json`, delete the object whose `userId` is `u-sara` (the admin) or delete the whole file, and start the server again. The seed entry is restored on start, so `admin` / `Aa@11223344` works again (and nothing else changes); then change it. If another administrator exists, they can simply set the password in Platform > Users.
- Upgrading from an older data folder: on start, users in `data/platform.json` without `username` / `active` get them from the seed (or a name-based username), and `data/credentials.json` is created from the seed.

API: `POST /api/auth/login | logout | change-password`, `GET /api/auth/me`, `GET|POST /api/admin/users`, `PUT /api/admin/users/:id`, `PUT .../:id/memberships`, `POST .../:id/password | unlock`. Every `/api/data` call needs a session; company routes need membership, writes need a role other than Viewer, import and reset need QA manager, platform changes and company creation need a platform admin.

## License
Spell QA runs only with a license bound to this installation (same Ed25519 scheme as the Spell ERP). Without one every API call except `GET /api/license` and `POST /api/license/activate` returns 403 `LICENSE_REQUIRED`, including sign-in, and the app shows only the activation screen.
- **Installation ID** `QA-XXXX-XXXX-XXXX-XXXX` is created on first start in `data/license.json` (git-ignored) together with the activated key. It is shown on the activation screen and under Platform > License.
- **Issuing a key (Spell, vendor machine):** send the installation ID to Spell Software, then run `node keygen.mjs issue QA-XXXX-XXXX-XXXX-XXXX --name "<licensee>" [--expires YYYY-MM-DD]` with the existing Spell license tool (`mobile_flutter/tool/license/keygen.mjs` in the ERP project) or the License Admin phone app. Paste the printed key and click Activate. A license works until the end of its expiry day (server local date); omit `--expires` for a perpetual license.
- **Renewal:** issue a new key for the same ID; a platform admin replaces it under Platform > License.
- Only the Spell **public** key is in the code (`server/license.ts`). The private key is never part of this project; a test scans the sources for it. Tests use a throwaway key pair.

## Seeds
`python scripts/import-workbook.py [workbook.xlsx]` (needs `pip install openpyxl`) rebuilds `data/seed/adwia`, `data/seed/nova-labs` and `data/seed/platform.json`, and checks 500 lots / 490 Conform / 9 Reject / 1 Hold and the score sum.

## Add a company
Platform admin: **Platform > Companies > New** (wizard: details, branding, template, forms, users). This creates `data/companies/<id>/` with empty collections. Then use **Import** to load a spreadsheet with column mapping. Manually: add a folder with the five JSON files (see a seed) and an entry in `data/platform.json`.

## Layout
`src/domain` pure rules and zod schemas, `src/data` repositories and TanStack Query hooks, `server` file store plugin, `src/features/*` screens, `src/components` design system, `tests` Vitest.
