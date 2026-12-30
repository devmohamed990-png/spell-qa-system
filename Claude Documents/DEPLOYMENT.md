# Spell QA: Hosted demo on Railway (design)

| Item | Value |
|---|---|
| Date | 2026-12-30 |
| Planned by | Claude Opus 5.5 |
| Implemented by | Sonnet 5.5 agents F (server, config) and G (UI) |
| User request | "Publish this app from GitHub and give me a URL to share with my friends" |
| User decisions | Host on **Railway** (replaces the first Render plan), deployed from the GitHub repo `devmohamed990-png/spell-qa-system`; demo data only (no ADWIA data) |

## 1. Decisions
| Id | Decision |
|---|---|
| D-32 | Host on Railway as one service built from the GitHub repo, **root directory `qa-system-fe`**, config as code in `qa-system-fe/railway.json`: build `npm ci && npm run build`, start `npx vite preview --host 0.0.0.0 --port $PORT`, health check `/api/license`, restart on failure. The Vite preview server runs the file-store, auth and license plugin. Deploys on every push to `main` (the owner merges `develop` → `main`). `render.yaml` is removed |
| D-33 | **Demo mode** `QA_DEMO=1`: on first start only the synthetic company `nova-labs` is seeded; ADWIA data is never loaded and never in the client bundle |
| D-34 | **Demo sign-in**: user `demo` (QA_MANAGER of Nova Labs) with the password from host env `QA_DEMO_PASSWORD`, shown on the login page through `GET /api/demo`; it cannot be changed or locked. The admin password comes from host env `QA_ADMIN_PASSWORD` |
| D-35 | **License**: `QA_INSTALLATION_ID` = `QA-UTLR-4VRL-QYNY-NEC2` (not secret) and secret `QA_LICENSE_KEY` (same as the ERP `LICENSE_KEY`) |
| D-36 | Behind Railway's proxy: `Secure` cookie on `X-Forwarded-Proto: https`; Origin check against the forwarded host; Vite `preview.allowedHosts` accepts `.up.railway.app` plus `QA_ALLOWED_HOSTS` |
| D-37 | **Persistent data**: a Railway volume mounted at `/data` and `QA_DATA_DIR=/data`, so data, users, sessions and the license survive restarts and redeploys. Cost: Railway trial credit, then the Hobby plan (about US$5/month; check railway.com) |
| D-38 | **No plain-text passwords in the repository** (user-approved cleanup after a blocked push): the demo and admin passwords exist only in the host's environment variables. README and docs refer to `QA_ADMIN_PASSWORD` / `QA_DEMO_PASSWORD`; the local bootstrap password is no longer written in any file (the seed keeps only its hash). The original bootstrap admin password was pushed once in commit `38f3968` and must be treated as exposed: never use it on a hosted install (set `QA_ADMIN_PASSWORD`), and change it locally |

## 2. Railway variables (service → Variables)
| Variable | Value | Secret |
|---|---|---|
| `QA_DEMO` | `1` | no |
| `QA_SEED_COMPANIES` | `nova-labs` | no |
| `QA_INSTALLATION_ID` | `QA-UTLR-4VRL-QYNY-NEC2` | no |
| `QA_DATA_DIR` | `/data` | no |
| `QA_LICENSE_KEY` | key issued by Spell Software for that ID | **yes** |
| `QA_ADMIN_PASSWORD` | strong password chosen by the owner | **yes** |
| `QA_DEMO_PASSWORD` | demo password to share with friends | shared on purpose, but not in git |

## 3. Owner steps (cannot be done from here)
1. Issue the license on the vendor machine: `node keygen.mjs issue QA-UTLR-4VRL-QYNY-NEC2 --name "Spell QA demo" --expires 2027-12-31`.
2. railway.com → sign in with GitHub → New Project → Deploy from GitHub repo → `spell-qa-system`.
3. Service → Settings: Root Directory `qa-system-fe`; branch `main`.
4. Service → Variables: add the table above.
5. Service → right-click → Attach Volume, mount path `/data`.
6. Service → Settings → Networking → Generate Domain → share `https://<name>.up.railway.app` with the demo username `demo` and the demo password.
