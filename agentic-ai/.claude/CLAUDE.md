# QA System (Spell QA) v0.1.0 MVP - Claude context

Spell QA is a **generic, multi-company** quality-assurance product for raw-material consignment and supplier performance evaluation. Each company has its own workspace (data, users, branding, evaluation template, form codes). The first company is **ADWIA Pharmaceuticals QA Department**; its workspace replaces the workbook `R.M Evalution from 1 to 500.xlsx`: the register of received raw-material (RM) consignments, the **Consignment Evaluation Sheet (FQA-P-050/03)** and the **Supplier Performance Evaluation Sheet (FQA-P-050/04)**, with the SAP supplier master.

- **Business source of truth:** `Claude Documents\BRD.md` (v0.4). Requirement ids BR-001 to BR-031, rules R-1 to R-24, open questions Q1 to Q11 (the MVP uses the proposed defaults).
- **Project docs:** `Claude Documents\` (`BRD.md`, `TECHNICAL.md`, `IMPLEMENTATION_PLAN.md`, `TEST_PLAN.md`, `STATUS.md`). Old HR System docs are in `Claude Documents\_archive-hr-system\` (do not use).
- **MVP scope (D-1, D-3):** one React project. **No separate backend project, no database.** Data is saved in **JSON files** in `qa-system-fe/data/` (one folder per company), read and written by a Vite plugin inside the React project (`server/json-file-store.ts`). Not browser memory, not localStorage.
- **Stack:** React 19 + TypeScript strict + Vite, **Tailwind CSS v4**, React Router, TanStack Query, React Hook Form + Zod, react-i18next, Headless UI, lucide-react, recharts, Vitest.
- **Project folder:** `..\qa-system-fe` (beside `agentic-ai` and `Claude Documents`).
- **Git:** one repository at the `QA System\` folder root, remote `origin` = `https://github.com/devmohamed990-png/spell-qa-system` (private). Work only on `develop`; the owner merges `develop` into `main`. Live data, credentials, sessions, license, the client workbook and review screenshots are git-ignored (root `.gitignore`).
- **Decisions:** D-1 to D-31 (with D-24b) in `IMPLEMENTATION_PLAN.md` and `AUTH_DESIGN.md`; ADRs QA-ADR-001 to 006 in `TECHNICAL.md`.
- **Sign-in:** username + password checked by the file-store plugin (scrypt hashes in git-ignored `data/credentials.json`, HttpOnly session cookie, Remember me = 30 days persisted as hashes in `data/sessions.json`). Bootstrap admin `admin` (password in README). Forced password change on first sign-in and after every admin reset. See `Claude Documents\AUTH_DESIGN.md`.

- **License:** activation like the ERP (`Claude Documents\LICENSE_DESIGN.md`): shared Spell Ed25519 public key compiled in, installation ID `QA-…`, keys issued on the vendor machine. **Never read, copy or reference the content of any private key file** (`license_private.pem`, `spellboard-private-key.json`); they must never enter this project.

## Current state (2026-12-30)
- MVP v0.1.0 built and green: `npm run typecheck`, `npm run lint`, Vitest 44 files / 289 tests, `npm run build`. Log: `Claude Documents\STATUS.md`.
- Dev server used in sessions: `npx vite --port 5181 --strictPort --host 127.0.0.1` from `qa-system-fe` (5180 is the default `npm run dev` port). Vite restarts when `server/**` changes, which ends non-remembered sessions.
- Screenshots for visual review: `node scripts/screenshot.mjs --path /c/adwia --size 1440x900 --lang en --theme light --out docs/screenshots/x.png` with env `QA_SHOT_USER` / `QA_SHOT_PASS` (on Git Bash prefix `MSYS_NO_PATHCONV=1`); `--anon` for the login page. Review screenshots yourself before reporting UI work as done.
- Open business questions: BRD Q1..Q11 (Q1 historic lots scored on Quality only; Q9 workbook score inconsistency on serial 331; Q11 force the bootstrap admin to change its password).

## UI conventions (decided with the user)
- Colours and themes = Smart Inventory ERP tokens (`D:\Work\Projects\ERP System\Inventory Management\frontend-react\src\index.css`, `src/lib/theme.tsx`): midnight (default, D-24a), light (light sidebar), dark, graphite, ocean, system (D-24). Company colour only tints the company tile/mark and printouts.
- Brand: Spell logo `src/assets/brand/spell-mark.svg` via `SpellMark`/`SpellLogo`; lockup "Spell | QA System" (ar "نظام ضمان الجودة"), gradient product name.
- Dropdowns = pill `SearchSelect` / `MultiSelect` like the Employee Portal and HR System. Grids = relaxed `DataTable` rows (no wrapping, two-line cells, density toggle).
- Dashboard ranking charts (top suppliers, origin countries) use the same `TrendChart` as "Lots by manufacturing month".
- Exports are Excel `.xlsx` via `exportXlsx` (D-25); never CSV. JSON stays only for the data backup bundle.
- Links are absolute (`/c/${companyId}/...`). Editable inputs inherit the page direction (Arabic caret on the right).

## Parallel agents
Large changes run as several `principle-frontend-engineer` agents (Sonnet) in parallel with disjoint file ownership recorded in `Claude Documents\PARALLEL_WORK.md`. Shared contracts (hooks, components) are written there first; agents report contract gaps instead of editing files they do not own. The main session (Opus) plans, assigns, reviews (full gate + screenshots) and updates the docs.

## Model policy (QA-ADR-004)
| Activity | Model |
|---|---|
| Thinking, planning, architecture, reviews | Claude Opus 5.5 (`claude-opus-5-5`), in plan mode |
| Implementation: frontend, tests | Claude Sonnet 5.5 (`claude-sonnet-5-5`) |

`settings.json` sets `"model": "opusplan"` (Opus while in plan mode, Sonnet otherwise) and pins the aliases to the exact IDs. The `architect` agent uses `model: opus`; the implementation agents use `model: sonnet`.

Workflow:
1. Plan in plan mode (Opus): BRD, rules, data model, decisions.
2. Delegate the implementation to `principle-frontend-engineer` (Sonnet).
3. Review the result in the main session (Opus) and update the docs.

## Index
### Business context
- [overview](context/business/overview.md) - product, users, scope
- [business-rules](context/business/business-rules.md) - testable rules QA-1..QA-44, traced to the BRD
- [domain-model](context/business/domain-model.md) - entities and relations
- [glossary](context/business/glossary.md) - QA and pharma terms
- [permissions](context/business/permissions.md) - roles and permission catalogue
- [user-flows](context/business/user-flows.md) - journeys F1..F13
### Architecture
- [system-design](context/architecture/system-design.md) - SPA layers, data layer, print, i18n
- [data-flow](context/architecture/data-flow.md) - JSON files, file store plugin, query cache, export/import
### Agents
- [architect](agents/architect.md) - design reviews and decisions (Opus 5.5)
- [principle-frontend-engineer](agents/principle-frontend-engineer.md) - React + Tailwind SPA (Sonnet 5.5)
- [principle-qa-engineer](agents/principle-qa-engineer.md) - tests (Sonnet 5.5)
- [principle-backend-engineer](agents/principle-backend-engineer.md) - phase 2 only (Sonnet 5.5)
- [principle-devops-engineer](agents/principle-devops-engineer.md) - phase 2 only (Sonnet 5.5)
### Skills
- Architecture: [system-design](skills/architecture/system-design.md), [scalability](skills/architecture/scalability.md), [reliability](skills/architecture/reliability.md), [performance-optimization](skills/architecture/performance-optimization.md), [observability](skills/architecture/observability.md), [resilience-patterns](skills/architecture/resilience-patterns.md), [microservices](skills/architecture/microservices.md), [event-driven](skills/architecture/event-driven.md)
- Coding: [clean-code](skills/coding/clean-code.md), [debugging](skills/coding/debugging.md), [refactoring](skills/coding/refactoring.md)

## Rules
- Base statements on the BRD and the decisions. Mark unknowns `TODO:` and never invent business rules; add open questions to the BRD.
- **Generic product:** never hardcode ADWIA (names, form codes, criteria, bands, QC pattern, material prefixes). Everything company-specific comes from the company document and its evaluation template.
- Scoring and classification are template-driven pure functions in `src/domain` (QA-ADR-003). Screens never compute scores themselves.
- Screens read and write data only through the TanStack Query hooks in `src/data/hooks` (QA-ADR-002). Business data is never kept in `localStorage`; only UI preferences (theme, language, sidebar) are.
- The printed forms must match each company's controlled documents (logo, title, form code, issue no., issue date from company settings).
- **No secrets in the repository.** Passwords exist only as salted scrypt hashes (server side). The one exception is the bootstrap admin's initial an owner-chosen password, chosen by the owner (D-20, Q11); it is documented in README and must be changed before shared or production use. Never log request bodies of auth calls; never return hashes to the browser; never keep tokens or passwords in browser storage.
- The ADWIA seed is the client's own workbook data (suppliers, materials, batches); no personal data beyond company names. The second demo company and all demo users are synthetic. `qa-system-fe/data/companies/` is git-ignored; only `data/seed/` is committed. Keep the repository private.
- R-12: the MVP is not a validated GxP record system; say so in the UI (About / settings) and in docs.
- After any task, update the affected context files and the task log in `Claude Documents\STATUS.md`; update `BRD.md` / `TECHNICAL.md` when the business or technical picture changes.
