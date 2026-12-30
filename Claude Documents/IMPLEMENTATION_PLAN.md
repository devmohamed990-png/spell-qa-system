# Spell QA: Implementation Plan (MVP v0.1.0)

| Item | Value |
|---|---|
| Date | 2026-12-30 |
| Planning model | Claude Opus 5.5 (`claude-opus-5-5`), main session |
| Implementation model | Claude Sonnet 5.5 (`claude-sonnet-5-5`), agent `principle-frontend-engineer` |
| Deliverable | `D:\Work\Projects\QA System\qa-system-fe` |

## 1. Decisions
| Id | Decision | Reason |
|---|---|---|
| D-1 | One React project `qa-system-fe`; no separate backend project, no database | User request 2026-12-30 |
| D-2 | Seed JSON generated from the ADWIA workbook; a second synthetic demo company | Proves the product is generic (user request) |
| D-3 | Data saved in **JSON files** under `qa-system-fe/data/`, read and written by a Vite plugin (`server/json-file-store.ts`) running in `npm run dev` / `npm run preview`. Not browser memory, not localStorage | User request: "data saved in JSON, not in memory". A browser cannot write project files on its own, so a small file adapter inside the React project is needed |
| D-4 | ~~Sign-in = pick a demo user~~ Superseded by D-16..D-23 (`AUTH_DESIGN.md`) | User request 2026-12-30 |
| D-5 | Tailwind CSS v4 with CSS-variable tokens, light and dark; runtime brand colour per company | User request; branding per company |
| D-6 | English default, Arabic available (RTL) | Controlled forms and data are English |
| D-7 | Register supplier names not in the ERP master become suppliers flagged `inErpMaster:false` | Every lot stays linked; mismatch visible |
| D-8 | Material type from configurable RM code prefixes (ADWIA 11 API, 12 excipient, else other) | Q4 |
| D-9 | Bands inclusive lower bound; unscored decisions (Hold) count 0 by default; incomplete lots counted with a visible incomplete count | Q1..Q3, faithful to the workbook |
| D-10 | Forms reproduced as print views; title, code, issue no. and date from company settings | BR-006, BR-012 |
| D-11 | Product brand "Spell QA"; each company shows its own logo, name and colour | User: professional branding and generic product |
| D-12 | Design system built inside `qa-system-fe` | The Employee Portal reference is not on this machine |
| D-13 | Multi-company workspaces with per-company templates (versioned), users and settings; platform admin creates companies | User request 2026-12-30: generic, works with other companies |
| D-14 | Spreadsheet import with column mapping (XLSX/CSV, `read-excel-file`) | Onboarding other companies from their own workbooks |
| D-16..D-23 | Username/password sign-in, scrypt hashes in `data/credentials.json`, HttpOnly session cookie, bootstrap admin `admin` (owner-chosen password, not stored in the repository), forced password change, admin user management, API access checks | User request 2026-12-30; details in `AUTH_DESIGN.md` |
| D-24 | Colours and themes are the **Smart Inventory ERP** tokens, copied from `..\ERP System\Inventory Management\frontend-react\src\index.css` + `src/lib/theme.tsx`: themes light (default, light sidebar), dark, midnight, graphite (dark sidebar), ocean (teal sidebar) + system, with the same theme menu and swatches. The company colour only tints the company logo tile, the company mark and the printed forms; it no longer overrides the UI primary | User request 2026-12-30: same colours as the inventory management system |
| D-25 | Exports are Excel `.xlsx` files written in the browser with `write-excel-file` 4.1.18 (pinned; MIT; npm audit clean; 4.1.16..4.1.17 had advisories in a transitive dependency). CSV export is removed | User request 2026-12-30 |
| D-26..D-31 | License activation like the ERP: shared Spell Ed25519 public key compiled in, private key never in the project, installation ID `QA-…` in git-ignored `data/license.json`, API gate `LICENSE_REQUIRED`, renewal by platform admin, test key injection only | User request 2026-12-30; `LICENSE_DESIGN.md` |
| D-24a | Default theme is **Midnight** (ERP `midnight`) when the user has not chosen one; an explicit choice, including System, is kept | User request 2026-12-30 |
| D-15 | Optimistic concurrency with a `revision` per file (409 `STALE_REVISION`) | Two browsers can edit the same files |

## 2. Work packages
| WP | Content | Owner | Exit criteria |
|---|---|---|---|
| WP-0 | Planning docs, agentic context, agent definition | Opus (main) | Docs reviewed |
| WP-1 | Scaffold (Vite React TS, Tailwind v4, ESLint/Prettier, Vitest), tokens, fonts, layout shell, i18n, theme, router, auth + company context, permission guard | Sonnet | `npm run build` green |
| WP-2 | Vite plugin JSON file store + zod schemas + repositories + query hooks; seed script and seeds (ADWIA, Nova Labs, platform); domain logic + tests | Sonnet | Seed checks pass (500 / 490 / 9 / 1); store tests green; data survives a restart |
| WP-3 | Consignments: register, detail, template-driven form, print, repeated-lot links | Sonnet | Totals match R-3..R-5 for both templates |
| WP-4 | Suppliers and materials | Sonnet | Lists, detail, edit, deactivate |
| WP-5 | Performance evaluations: generator, sheet, save, submit, approve/return, print | Sonnet | R-6..R-9 |
| WP-6 | Dashboard and reports with charts and CSV | Sonnet | KPIs match the seed |
| WP-7 | Company settings (general, branding, template editor with versioning, forms, users, data export/import/reset); platform companies + wizard; spreadsheet import | Sonnet | New company end to end; export → import round trip |
| WP-8 | Polish: ar/en, RTL, dark mode, responsive, a11y, states; tests; README | Sonnet | tsc, lint, vitest, build green |
| WP-9 | Review against BRD and rules, update docs and STATUS | Opus (main) | STATUS updated |

## 3. Seed expectations
- ADWIA: 500 consignments (490 Conform, 9 Reject, 1 Hold `R 393/26` with serial 500), 364 ERP suppliers + register-only names, 192 materials, 17 repeated-lot groups, template `PHARMA_RM_STANDARD_100` v1, forms FQA-P-050/03 and FQA-P-050/04 issue 12, 2026-10-01.
- Nova Labs (demo, synthetic): different template, about 40 lots, 8 suppliers.
- Users (synthetic): Sara Platform (platform admin), Nadia Farouk (ADWIA QA Manager), Omar Hassan (ADWIA QA Officer), Mona Adel (ADWIA Viewer), Karim Nabil (Nova Labs QA Manager, also ADWIA Viewer).

## 4. Run
```
cd qa-system-fe
npm install
npm run dev      # http://localhost:5180 (data read/written in qa-system-fe/data)
npm test
npm run build && npm run preview
```
