# System Design (MVP, as built 2026-12-30)

One React project `qa-system-fe`: the SPA plus a Vite plugin that stores data in JSON files and handles sign-in. No separate backend project, no database. Full detail: `Claude Documents/TECHNICAL.md`, `AUTH_DESIGN.md`.

## Layers
| Layer | Folder | Responsibility |
|---|---|---|
| App shell | `src/app` | Router, providers (Query, i18n, theme, auth, company), guards (`RequireAuth`, `mustChangePassword` → `/change-password`, membership, permission), layout (sidebar with Spell lockup + company switcher, top bar with breadcrumbs, Ctrl K palette, language, `ThemeMenu`, user menu) |
| Features | `src/features/<area>` | auth (login, change password), platform (companies, wizard, users), dashboard, consignments, suppliers, materials, evaluations, reports, import, settings |
| Design system | `src/components/ui`, `charts`, `print`, `brand` | Token-driven Tailwind v4 components; `SearchSelect`/`MultiSelect` pill dropdowns; `DataTable` (relaxed rows, density, sticky first column); `TrendChart`/`DonutChart`; `PrintLayout`; `SpellMark`/`SpellLogo` |
| Domain | `src/domain` | Pure rules: scoring, bands, QC pattern, material types, template validation, password policy, colour/contrast, xlsx model, zod schemas |
| Data (client) | `src/data` | Repositories (`fetch('/api/...')`, `credentials: 'same-origin'`), TanStack Query hooks, `DomainError`; global 401 → signed out, 403 `PASSWORD_CHANGE_REQUIRED` → refetch me |
| Export | `src/lib/exportXlsx.ts` | Lazy-loads `write-excel-file` 4.1.18 (pinned, D-25) and downloads `.xlsx` |
| File store + auth | `server/json-file-store.ts`, `server/auth.ts`, `server/http.ts` | Vite plugin (dev + preview): REST over `data/`, scrypt auth, sessions, access checks (D-23), atomic writes, revisions, seed copy and migration |
| Data files | `data/seed/**` (committed); `data/platform.json`, `data/companies/**`, `data/credentials.json`, `data/sessions.json` (git-ignored) | Saved data |
| i18n | `src/i18n/locales/{en,ar}/<ns>.json` | Auto-loaded namespaces; English default, Arabic RTL |
| Tooling | `scripts/import-workbook.py`, `scripts/screenshot.mjs` | Seed from the workbook; signed-in headless screenshots (env `QA_SHOT_USER` / `QA_SHOT_PASS`) |

## Cross-cutting conventions
- **Company scope:** routes under `/c/:companyId`; query keys start with `['company', companyId, ...]`.
- **Links:** always absolute (`/c/${companyId}/settings/forms`). Relative links inside splat-mounted areas repeat segments in React Router 7 (bug fixed 2026-12-30).
- **Permissions:** client `useCan`/`<Can>`/route guards for display; the server enforces access (D-23).
- **States:** loading skeleton, empty, error, forbidden, 409 `STALE_REVISION` (refetch + toast).
- **Theme:** ERP Smart Inventory tokens and themes (light default, dark, midnight, graphite, ocean, system; D-24). The company colour only tints the company tile/mark and printouts (`--company`).
- **Brand:** Spell logo vector `src/assets/brand/spell-mark.svg` (traced from `D:\Work\Spell Software\Spell Logo.jpeg`); lockup "Spell | QA System" (ar "نظام ضمان الجودة").
- **RTL:** editable inputs inherit the page direction (no `dir="ltr"`, no `unicode-bidi: plaintext`); read-only codes may be `dir="ltr"`.
- **Export:** Excel `.xlsx` only, file name `<company>-<page>-yyyymmdd.xlsx`, rows = all filtered rows.
- **Print:** `PrintLayout` with company form metadata (A4).
- **Phase 2:** a production backend implements the same `/api` shape; repositories switch base URL; hooks and screens stay.
