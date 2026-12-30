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
Open the app and sign in as the bootstrap administrator, username `admin`. **The local bootstrap admin password is set by the owner; on hosted installs use `QA_ADMIN_PASSWORD`.** It is not written in any file (the seed keeps only a hash), so change it (user menu > Change password) before the app is used by anyone else (open question Q11). The demo users (`nadia.farouk`, `omar.hassan`, `mona.adel`, `karim.nabil`) have no password and cannot sign in until the administrator sets one.

- The administrator (platform admin) opens **Platform > Users** to create users (username, name, title, temporary password, companies and roles), change roles, activate or deactivate users, unlock a locked account and **set a user's password**. A temporary password (typed or generated, shown once) forces that user to choose their own password at the next sign-in; setting it also ends the user's open sessions.
- A company's QA manager can change the roles of members of that company in Settings > Users (never the last QA manager). Passwords are set by the administrator only.
- Password policy: 8 to 128 characters with upper case, lower case, digit and special character, and not equal to the username. 5 wrong passwords lock the account for 15 minutes. Sessions end after 8 hours without activity or when the dev server restarts (except remembered sessions).
- "Remember me" at sign-in keeps the session for 30 days (absolute, survives a server restart; stored hashed in `data/sessions.json`, git-ignored); otherwise the session ends with the browser or after 8 hours idle.
- Passwords are stored as scrypt hashes in `data/credentials.json` (git-ignored); the browser never receives them. The session is an HttpOnly, SameSite=Strict cookie `qa_session`.
- **Forgotten administrator password:** stop the server, open `data/credentials.json`, delete the object whose `userId` is `u-sara` (the admin) or delete the whole file, and start the server again. The seed entry is restored on start. Then sign in with the owner-set seed password and change it, or start the server once with `QA_ADMIN_PASSWORD` set (hosted installs: change that variable and redeploy). If another administrator exists, they can simply set the password in Platform > Users.
- Upgrading from an older data folder: on start, users in `data/platform.json` without `username` / `active` get them from the seed (or a name-based username), and `data/credentials.json` is created from the seed.

API: `POST /api/auth/login | logout | change-password`, `GET /api/auth/me`, `GET|POST /api/admin/users`, `PUT /api/admin/users/:id`, `PUT .../:id/memberships`, `POST .../:id/password | unlock`. Every `/api/data` call needs a session; company routes need membership, writes need a role other than Viewer, import and reset need QA manager, platform changes and company creation need a platform admin.

## License
Spell QA runs only with a license bound to this installation (same Ed25519 scheme as the Spell ERP). Without one every API call except `GET /api/license` and `POST /api/license/activate` returns 403 `LICENSE_REQUIRED`, including sign-in, and the app shows only the activation screen.
- **Installation ID** `QA-XXXX-XXXX-XXXX-XXXX` is created on first start in `data/license.json` (git-ignored) together with the activated key. It is shown on the activation screen and under Platform > License.
- **Issuing a key (Spell, vendor machine):** send the installation ID to Spell Software, then run `node keygen.mjs issue QA-XXXX-XXXX-XXXX-XXXX --name "<licensee>" [--expires YYYY-MM-DD]` with the existing Spell license tool (`mobile_flutter/tool/license/keygen.mjs` in the ERP project) or the License Admin phone app. Paste the printed key and click Activate. A license works until the end of its expiry day (server local date); omit `--expires` for a perpetual license.
- **Renewal:** issue a new key for the same ID; a platform admin replaces it under Platform > License.
- Only the Spell **public** key is in the code (`server/license.ts`). The private key is never part of this project; a test scans the sources for it. Tests use a throwaway key pair.

## Deploy to Railway (hosted demo)
`railway.json` (config as code) tells Railway to build from the `Dockerfile` (`npm ci`, `npm run build`, then `npx vite preview --host 0.0.0.0 --port $PORT` as the container command), check `/api/license` and restart on failure. The Dockerfile is deliberate: an automatic builder would detect a Vite SPA and serve `dist/` statically, so `/api/*` would return `index.html`. The Vite preview server runs the file store, sign-in and license plugin. Only the synthetic Nova Labs company is loaded; the client bundle contains no ADWIA data (tested). A volume mounted at `/data` (`QA_DATA_DIR=/data`) keeps data, users, sessions and the license across restarts and redeploys; on the first start of an empty volume the folders are created and the seed is copied from the repository.

| Variable | Meaning | Secret |
|---|---|---|
| `QA_DEMO=1` | demo mode: seeds only `nova-labs`, creates the user `demo` (QA manager of Nova Labs, never forced to change its password, cannot be changed: 403 `DEMO_ACCOUNT`); `GET /api/demo` returns only `{demo, username}`, never the password. Without `QA_DEMO_PASSWORD` there is no demo user | no |
| `QA_SEED_COMPANIES` | comma-separated companies to seed on first start (default `nova-labs` in demo mode) | no |
| `QA_INSTALLATION_ID` | fixed installation ID (`QA-UTLR-4VRL-QYNY-NEC2` for the demo) | no |
| `QA_DATA_DIR` | data folder (`/data`, the volume mount path) | no |
| `QA_LICENSE_KEY` | license key for that ID. The environment wins over `data/license.json` after every restart; a key activated through the UI replaces it only until the next restart | yes |
| `QA_ADMIN_PASSWORD` | password of `admin`, applied on every start (chosen by the owner) | yes |
| `QA_DEMO_PASSWORD` | the demo user's password; the owner shares it privately, it is not shown in the app and never committed | yes |
| `QA_ALLOWED_HOSTS` | extra host names for a custom domain (`.up.railway.app` is always allowed); `PORT` is also honoured | no |

Passwords exist only in the host's variables, never in the repository.

Troubleshooting: "Something went wrong. The server returned data in an unexpected format" or "The app server is not running behind this address" means `/api/*` answered with a web page. The service is being served as a static site instead of by the Dockerfile: check Settings > Build that the builder is Dockerfile (path `Dockerfile`, Root Directory `qa-system-fe`) and that no custom start command overrides it, then redeploy.

Owner steps: 1) on the vendor machine run `node keygen.mjs issue QA-UTLR-4VRL-QYNY-NEC2 --name "Spell QA demo" --expires 2027-12-31`; 2) railway.com > sign in with GitHub > New Project > Deploy from GitHub repo > `spell-qa-system`; 3) Service > Settings: Root Directory `qa-system-fe`, branch `main`; 4) Service > Variables: add the table above; 5) right-click the service > Attach Volume, mount path `/data`; 6) Settings > Networking > Generate Domain, then share `https://<name>.up.railway.app` and, privately, the demo username and password. Railway offers a trial credit, then the Hobby plan (check railway.com for the price). Behind Railway's proxy the session cookie is `Secure` and the Origin check uses `X-Forwarded-Host`.

## Seeds
`python scripts/import-workbook.py [workbook.xlsx]` (needs `pip install openpyxl`) rebuilds `data/seed/adwia`, `data/seed/nova-labs` and `data/seed/platform.json`, and checks 500 lots / 490 Conform / 9 Reject / 1 Hold and the score sum.

## Add a company
Platform admin: **Platform > Companies > New** (wizard: details, branding, template, forms, users). This creates `data/companies/<id>/` with empty collections. Then use **Import** to load a spreadsheet with column mapping. Manually: add a folder with the five JSON files (see a seed) and an entry in `data/platform.json`.

## Layout
`src/domain` pure rules and zod schemas, `src/data` repositories and TanStack Query hooks, `server` file store plugin, `src/features/*` screens, `src/components` design system, `tests` Vitest.

© 2026 Spell Software. All rights reserved. See `../LICENSE`.
