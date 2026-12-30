# Parallel implementation: ownership and contracts

## Phase D: polish and export (2026-12-30)
| Agent | Owned |
|---|---|
| **G** (continued) | Logo and lockup, login hero, navbar, Remember me UI, ERP themes (`src/index.css`, `src/app/**`, `src/components/**`), dashboard charts, consignments grid, Consignments Excel export, settings tab routing |
| **F** (continued) | Remember me server, user directory, membership merge fix, `DEFAULT_BRAND` |
| **H: Excel export** | `src/lib/exportXlsx.ts`, `src/domain/xlsx.ts`, reports export; removed `src/domain/csv.ts` |
Dependency rule: only the main session installs packages (it pinned `write-excel-file` 4.1.18 after checking `npm audit`).

## Phase C: sign-in and users (2026-12-30, see `AUTH_DESIGN.md`)
| Agent | Owns |
|---|---|
| **F: auth server + data** | `server/**`, `data/seed/**` (+ migration of live `data/platform.json`, `data/credentials.json`), `src/domain/password.ts`, `src/domain/schemas.ts` (AppUser: `username`, `active`), `src/data/**`, `tests/server/**`, `tests/data/**`, `tests/domain/password*`, `README.md`, `.gitignore` |
| **G: auth UI** | `src/features/auth/**`, `src/app/**`, `src/features/platform/**` (add Users page), `src/features/settings/UsersPage.tsx` (+ its tests), `src/i18n/locales/{en,ar}/{common,auth,platform,settings}.json`, `tests/app/**`, `tests/features/auth/**`, `tests/features/platform/**`, `tests/features/settings/users*` |
G codes against the contract in `AUTH_DESIGN.md` §5 and mocks `@/data/hooks` in tests until F's hooks land.


Planned by Claude Opus 5.5 on 2026-12-30 (user request: run more than one agent). All implementation agents run on Claude Sonnet 5.5 as `principle-frontend-engineer`.
**Rule: an agent edits only the paths it owns.** Anything needed outside them is requested in its final report (or via a stub it owns), never edited directly.
`package.json` / `npm install`: dependencies are already installed. No agent adds packages; if one is truly needed, it reports it.

## Phase A (two agents in parallel)
| Agent | Owns |
|---|---|
| **A: data** (already running) | `src/domain/**`, `server/**`, `scripts/**`, `data/**`, `src/data/**`, `tests/domain/**`, `tests/data/**`, `tests/server/**`, `tests/setup.ts`, `vite.config.ts`, `tsconfig*`, `eslint.config.js`, `package.json`, `README.md`, `.gitignore` |
| **B: shell + design system** | `index.html`, `src/main.tsx`, `src/index.css`, `src/app/**`, `src/components/**`, `src/i18n/index.ts`, `src/i18n/locales/{en,ar}/common.json`, `src/features/auth/**`, `src/features/_placeholder/**`, `public/**`, `tests/components/**`, `tests/app/**` |

## Phase B (after A and B finish: three feature agents in parallel)
| Agent | Owns |
|---|---|
| C: quality | `src/features/consignments/**`, `src/features/materials/**`, `src/features/evaluations/**`, locales `consignments.json`, `materials.json`, `evaluations.json` |
| D: insight + master data | `src/features/dashboard/**`, `src/features/reports/**`, `src/features/suppliers/**`, locales `dashboard.json`, `reports.json`, `suppliers.json` |
| E: administration | `src/features/settings/**`, `src/features/platform/**`, `src/features/import/**`, locales `settings.json`, `platform.json`, `import.json` |
Each feature agent exports `routes` from `src/features/<area>/routes.tsx`; agent B's router lazy-loads these files (placeholders until they exist).

## Contract: data hooks (`@/data/hooks`, implemented by A)
All hooks use TanStack Query; query keys start with `['platform']` or `['company', companyId, ...]`; mutations invalidate by prefix. Errors are `DomainError { code: string; status: number; message: string }` from `@/data/errors`.
```ts
// platform
usePlatform(): UseQueryResult<PlatformDoc>                       // companies + users
useCreateCompany(): UseMutationResult<CompanySummary, DomainError, CreateCompanyBody>
useSavePlatform(): UseMutationResult<PlatformDoc, DomainError, PlatformDoc>
// company
useCompany(companyId): UseQueryResult<Company>
useSaveCompany(companyId): UseMutationResult<Company, DomainError, Company>
useConsignments(companyId): UseQueryResult<Consignment[]>
useConsignment(companyId, id): UseQueryResult<Consignment | undefined>
useSaveConsignment(companyId): UseMutationResult<Consignment, DomainError, Consignment>   // create or update (by id)
useSuppliers(companyId), useSaveSupplier(companyId)
useEvaluations(companyId), useEvaluation(companyId, id), useSaveEvaluation(companyId)
useRepeatGroups(companyId)
useExportCompany(companyId) /* returns bundle */, useImportCompany(companyId), useResetCompany(companyId)
useImportRows(companyId): UseMutationResult<{ created: number; suppliersCreated: number }, DomainError, { consignments: Consignment[]; suppliers: Supplier[] }>
// helpers
useTemplate(companyId, version?): EvaluationTemplate | undefined   // active version when omitted
```
Types come from `@/domain/schemas`. Rules from `@/domain/*` (scoring, classification, permissions, qcNumber, materialType, expiry, csv, color, templateValidation).

## Contract: app shell (implemented by B)
```ts
// @/app/auth
useAuth(): { user: AppUser | null; signIn(userId: string): void; signOut(): void }   // user id kept in sessionStorage (UI preference, not business data)
useCompanyId(): string                    // from /c/:companyId
useCan(perm: Permission): boolean; <Can perm="...">...</Can>
// @/components/ui (named exports)
Button, IconButton, Card, CardHeader, Badge, DecisionBadge, BandBadge, StatCard, StatGrid, ScoreRing, CompletenessMeter,
DataTable, FilterBar, SearchSelect, Field, Input, Select, Textarea, Checkbox, RadioCards, Tabs, Dialog, ConfirmDialog, Drawer,
Toast (useToast), EmptyState, ErrorState, ForbiddenState, Skeleton, PageHeader, Stepper, ColorPicker, LogoUpload, Pagination
// @/components/charts
ChartCard, DonutChart, BarSeriesChart, TrendChart
// @/components/print
PrintLayout, PrintHeader, PrintFooter        // company logo/name/department, form title/code/issue; A4
// @/app/layout
PageContainer; useBreadcrumbs(items)
```
i18n: namespaces per feature in `src/i18n/locales/{en,ar}/<ns>.json`, loaded by `src/i18n/index.ts` via `import.meta.glob` (so feature agents add files without editing index.ts).

## Phase A results (as built, binding for C/D/E)
- **Data (A):** hooks in `@/data/hooks`: `usePlatform, useSavePlatform, useCreateCompany, useCompany, useSaveCompany, useTemplate(companyId, version?), useConsignments, useConsignment, useSaveConsignment, useSuppliers, useSaveSupplier, useEvaluations, useEvaluation, useSaveEvaluation, useDeleteEvaluation, useRepeatGroups, useSaveRepeatGroup, useExportCompany (mutation → bundle), useImportCompany, useResetCompany, useImportRows`, plus `qk`. Errors: `DomainError, isDomainError, isStale` from `@/data/errors`. Store codes `STALE_REVISION, VALIDATION_FAILED, NOT_FOUND, COMPANY_EXISTS, NETWORK`; domain codes from `@/domain/consignmentRules` and `@/domain/templateValidation`. `CompanySummary.hasSeed` hides Reset when false. A company PUT syncs the platform index → invalidate `['platform']` after `useSaveCompany`. `useCreateCompany` body also accepts `memberships` and `newUsers`. `evaluations.json` is empty in both seeds.
- **Shell (B):** each `src/features/<area>/routes.tsx` must `export const routes: RouteObject[]` with paths relative to the mount: `/c/:companyId/<area>/*` (consignments, materials, evaluations, suppliers, reports, import, settings); `dashboard` uses `[{ index: true, element }]` at `/c/:companyId`; `platform` mounts at `/platform/*` with paths `companies` and `companies/new`. The router already applies `RequirePermission` per area; use `<Can perm>` for finer actions.
- `@/app/auth`: `useAuth() {user, signIn, signOut, loading}`, `useCompanyId`, `useCan`, `Can (perm | perm[], fallback?)`, `RequirePermission`. `@/app/company`: `useCurrentCompany()`. `@/app/layout`: `PageContainer (narrow?)`, `useBreadcrumbs([{label, to?}])`. `@/app/branding`: `applyBrand, resetBrand`.
- `@/i18n`: `useLang, setLanguage, useLocalText() → (I18nText) => string, localText, formatDate (dd/MM/yyyy), dirOf`. Feature namespaces: `src/i18n/locales/{en,ar}/<ns>.json`, auto-loaded; use `useTranslation('<ns>')`.
- `@/components/ui`: `Button, ButtonLink, IconButton, Card, CardHeader, Badge, DecisionBadge({decision:{label,tone}}), BandBadge({band:{label,tone}}), StatCard, StatGrid, ScoreRing, CompletenessMeter, DataTable, FilterBar, Pagination, Field, Input, Select, Textarea, Checkbox, RadioCards, SearchSelect, Tabs, TabPanel, Dialog, ConfirmDialog, Drawer, ToastProvider, useToast (success/error/info/warning), EmptyState, ErrorState, ForbiddenState, NotFoundState, useErrorMessage, Skeleton, PageHeader, Stepper, ColorPicker, LogoUpload, CompanyMark, cn`. `DataTable` props: `rows, rowKey, onRowClick, caption (required), loading, empty, density, pageSize (25; 0 = no paging), defaultSort, maxHeight`; `Column<T> = {key, header, cell, sortValue?, numeric?, align?, width?, hideBelow?, className?}`.
- `@/components/charts`: `ChartCard, DonutChart, BarSeriesChart, TrendChart`. `@/components/print`: `PrintLayout({company, form, subtitle?, preparedBy?, reviewedBy?, children})` (screen toolbar Back/Print + A4 sheet), `PrintHeader, PrintFooter`.
- Not built in phase A: `TemplateEditor`, `ColumnMapper` → Agent E builds them inside `src/features/settings` / `src/features/import`.
- Shared components are owned by B (finished). If a feature agent needs a change there, build a local component in its own feature folder and report it instead.
