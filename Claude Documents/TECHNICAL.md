# Spell QA: Technical Design

| Item | Value |
|---|---|
| Version | 0.2 |
| Date | 2026-12-30 |
| Scope | MVP v0.1.0: React project `qa-system-fe`, multi-company, data in JSON files, no separate backend, no database |
| Business source | `BRD.md` v0.2 |

## 1. Architecture
```
Browser (React SPA)                                 qa-system-fe (Node, same project)
 features/*  ──hooks (TanStack Query)──> repositories ──fetch /api/data/*──> Vite plugin "json-file-store"
 components/ui, charts                                                         │ read / validate / atomic write
 domain/ (pure rules, template-driven)                                         ▼
                                                              qa-system-fe/data/
                                                                platform.json
                                                                companies/<companyId>/company.json
                                                                                     /consignments.json
                                                                                     /suppliers.json
                                                                                     /evaluations.json
                                                                                     /repeat-groups.json
                                                                seed/<companyId>/... (pristine copies for reset)
```
- The **JSON file store** is a Vite plugin in `qa-system-fe/server/json-file-store.ts`, registered with `configureServer` and `configurePreviewServer`, so it runs with `npm run dev` and `npm run preview`. It is part of the React project (no separate backend project, no database). It does file I/O and structural validation only; business rules stay in `src/domain` (QA-ADR-003).
- Screens use hooks only. Repositories are the only code that calls `/api/data`. A production backend can later implement the same HTTP shape (QA-ADR-002).
- Static hosting without Node is not supported in the MVP (BRD Q8 / D-3).

## 2. Stack
React 19 + TypeScript strict + Vite, React Router 7, TanStack Query 5, React Hook Form + Zod, react-i18next, Headless UI, lucide-react, recharts, Tailwind CSS v4 (CSS-variable tokens), `read-excel-file` (spreadsheet import), Vitest + Testing Library, ESLint + Prettier. npm. Node 22.

## 3. File store API (`/api/data`)
| Method | Path | Body / result |
|---|---|---|
| GET | `/api/data/platform` | `{ companies: CompanySummary[], users: AppUser[] }` |
| PUT | `/api/data/platform` | whole platform document (zod-validated) |
| GET | `/api/data/companies/:companyId/:collection` | collection document |
| PUT | `/api/data/companies/:companyId/:collection` | whole collection document with `revision`; 409 `STALE_REVISION` if the file revision differs |
| POST | `/api/data/companies` | create a company folder from a template (`{ company, templateId }`) |
| GET | `/api/data/companies/:companyId/export` | one JSON bundle of all collections |
| POST | `/api/data/companies/:companyId/import` | bundle → validate all → replace all files |
| POST | `/api/data/companies/:companyId/reset` | copy `data/seed/<companyId>` back (only companies that have a seed) |
- `collection` ∈ `company | consignments | suppliers | evaluations | repeat-groups`; `companyId` must match `^[a-z0-9-]{2,40}$` (no path traversal).
- Each collection file: `{ "revision": n, "updatedAt": iso, "items": [...] }` (company.json holds the object under `"company"`). Writes increment `revision`, write `file.tmp` then rename, 2-space pretty JSON, UTF-8. One in-process queue per file serializes writes.
- Errors are `application/problem+json` with `code` (`STALE_REVISION`, `VALIDATION_FAILED`, `NOT_FOUND`, `COMPANY_EXISTS`).
- `data/` is git-ignored except `data/seed/`; the first start copies `seed/` to `companies/` when a company folder is missing.

## 4. Data model
```ts
interface Company {
  id: string; name: string; shortName: string; department: string;
  logoDataUrl: string | null; primaryColor: string;           // branding (NFR-7)
  qcNoPattern: string;                                         // e.g. "R {n}/{yy}"
  materialTypes: { prefix: string; type: 'API' | 'EXCIPIENT' | 'OTHER' }[];
  forms: { consignment: FormMeta; performance: FormMeta };
  expiryWarningDays: number;
  templates: EvaluationTemplate[]; activeTemplateVersion: number;
  active: boolean; createdAt: string;
}
interface FormMeta { title: string; code: string; issueNo: string; issueDate: string }
interface EvaluationTemplate {
  version: number; name: string;
  criteria: { key: string; label: I18nText; weight: number; options: { key: string; label: I18nText; points: number }[] }[];
  decisions: { key: string; label: I18nText; tone: 'success' | 'danger' | 'warning' | 'neutral'; linkedCriterion: string | null; linkedOption: string | null }[]; // null option = not scored
  bands: { key: string; label: I18nText; minPercent: number; tone: string }[];  // sorted desc
}
type I18nText = { en: string; ar: string };

interface Consignment {
  id: string; serial: number; qcNo: string; rmCode: string; rmName: string;
  supplierBatchNo: string; sapBatchNo: string | null;
  mfgDate: string | null; expDate: string | null; receivedDate: string | null;
  supplierId: string; manufacturerName: string; manufacturerCountry: string | null;
  decision: string;                               // template decision key
  templateVersion: number;
  scores: Record<string, string | null>;          // criterionKey -> optionKey
  remarks: string | null; repeatGroupId: string | null;
  createdAt: string; updatedAt: string; createdBy: string; updatedBy: string;
}
interface Supplier { id: string; erpCode: string | null; name: string; street: string | null; city: string | null; country: string | null; inErpMaster: boolean; active: boolean }
interface PerformanceEvaluation {
  id: string; number: string; supplierId: string; rmCode: string | null;
  periodFrom: string | null; periodTo: string | null; includeUnscored: boolean;
  templateVersion: number;
  lines: { consignmentId: string; qcNo: string; rmName: string; batchNo: string; points: number; percent: number; complete: boolean }[];
  sumPercent: number; batches: number; average: number; bandKey: string | null;
  status: 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'RETURNED';
  preparedBy: string; preparedAt: string; reviewedBy: string | null; reviewedAt: string | null; reviewComment: string | null;
}
interface AppUser { id: string; name: string; title: string; platformAdmin: boolean; memberships: { companyId: string; role: 'QA_MANAGER' | 'QA_OFFICER' | 'VIEWER' }[] }
```
The ADWIA template stores option keys; points come from the template version, so a template change never rewrites history (R-14).

## 5. Domain logic (`src/domain`, pure, unit tested)
- `scoring.ts`: `pointsFor(template, scores, decision)` applies the decision link (R-3), `totalPoints`, `maxPoints`, `percent`, `isComplete`.
- `classification.ts`: `bandFor(template, percent)` (R-7, inclusive lower bound), `performance(consignments, template, opts)` → lines, sum, batches, average, band, incompleteCount, linkedOnlyAverage (Q1).
- `qcNumber.ts`: pattern parse/format and next number per year.
- `materialType.ts`: prefix lookup from company settings.
- `templates/library.ts`: `PHARMA_RM_STANDARD_100` (the ADWIA FQA-P-050 scheme) and `BLANK`.
- `schemas.ts`: zod schemas for every file, form and import bundle (shared by the client and the Vite plugin).

## 6. Seeds
- `scripts/import-workbook.py` (developer, once): openpyxl, `data_only=True`. Writes `data/seed/adwia/*.json`: 500 consignments (decision keys CONFORM/REJECT/HOLD, quality option PASS/FAIL/null, other criteria null, `F`=0 → null, `00:00` time cells → null, missing serial → 500), suppliers from SAP SUPPLIERS (country = computed column E) plus register names not in the master (`inErpMaster:false`), repeat groups from the notes sheet. Checks: 500 / 490 / 9 / 1 and score sum equal to column R.
- `data/seed/nova-labs/`: a second, **synthetic** demo company "Nova Labs (demo)" with a different template (e.g. 5 criteria) and about 40 synthetic lots, to prove the product is generic.
- `data/seed/platform.json`: companies and synthetic demo users (platform admin, ADWIA manager/officer/viewer, Nova Labs manager).

## 7. UI and branding
> **Colours superseded by D-24:** Smart Inventory ERP tokens and themes (light default, dark, midnight, graphite, ocean, system). Company `primaryColor` only tints the company logo tile, company mark and printouts.

- Product brand **Spell QA**, tagline "Supplier Quality Intelligence". The current company's logo, name and primary colour appear in the sidebar header, top bar and printouts; the product brand stays in the sign-in screen and footer.
- Tokens as CSS variables in `index.css` (`@theme`), light and dark; `--brand` and its tints are set at runtime from `company.primaryColor` (with a contrast check: fall back to the default teal `#0E7C86` if contrast with white is below 4.5:1).
- Default palette: deep navy sidebar `#0B1F2A`, teal brand, emerald / amber / rose / slate semantic tones mapped from template `tone`.
- Fonts: Inter and IBM Plex Sans Arabic (Google Fonts); tabular numbers for scores.
- Layout: collapsible sidebar (Overview, Quality, Master data, Reports, Administration), company switcher at the top of the sidebar, slim top bar with breadcrumbs, command search (Ctrl K), language, theme, user menu. Max width 1440 px, 8 px grid, 12 px radius, subtle shadows.
- Components: StatCard, ScoreRing, DecisionBadge, BandBadge, CompletenessMeter, DataTable, FilterBar, EmptyState, ErrorState, Skeleton, Dialog, Drawer, Toast, Tabs, Stepper, ColorPicker, LogoUpload, TemplateEditor, ColumnMapper, PrintLayout.
- Every view: loading, empty, error, forbidden; 409 `STALE_REVISION` → refetch and tell the user that someone else saved first.
- Print: `PrintLayout` reproduces the company forms (logo + name + department header, title, fields, criteria table with chosen option highlighted, totals, band table, Prepared by / Reviewed by, footer with form code, issue no. and date). A4 portrait.

## 8. Routing
| Path | Screen | Permission |
|---|---|---|
| `/login`, `/change-password`, `/select-company` | Sign-in (username + password), change password (forced or voluntary), company picker | public / signed in |
| `/platform/users` | User management (create, roles, set password, activate, unlock) | `platform.manage` |
| `/c/:companyId` | Dashboard | `dashboard.view` |
| `/c/:companyId/consignments[/new|/:id|/:id/edit|/:id/print]` | Register, form, detail, print | `consignment.view` / `.manage` |
| `/c/:companyId/suppliers[/:id]` | Suppliers | `supplier.view` / `.manage` |
| `/c/:companyId/materials[/:rmCode]` | Materials | `consignment.view` |
| `/c/:companyId/evaluations[/new|/:id|/:id/print]` | Performance evaluations | `evaluation.view` / `.manage` / `.approve` |
| `/c/:companyId/reports/:report` | Reports | `report.view` |
| `/c/:companyId/import` | Spreadsheet import | `consignment.manage` + `supplier.manage` |
| `/c/:companyId/settings/{general,branding,template,forms,users,data}` | Company settings | `settings.view` / `settings.manage` |
| `/platform/companies[/new]` | Companies and creation wizard | `platform.manage` |

## 9. Testing
Vitest: domain (scoring with the ADWIA and Nova templates, bands, QC numbers, material types, schemas), file store (atomic write, revision conflict, path validation, seed copy, import/export round trip, in a temp folder), components (consignment form, performance sheet, permission gating, template editor validation). See `TEST_PLAN.md`.

## 10. ADRs
| Id | Decision |
|---|---|
| QA-ADR-001 | MVP persistence = JSON files on disk via a Vite plugin inside the React project; no database, no browser storage for business data (user decisions 2026-12-30). Browser `localStorage` only for UI preferences (theme, language, sidebar) |
| QA-ADR-002 | Repository + TanStack Query boundary with a REST shape, so a production backend can replace the plugin |
| QA-ADR-003 | Scoring and classification are template-driven data + pure functions in `src/domain` |
| QA-ADR-004 | Model policy: planning and reviews on Claude Opus 5.5 (`claude-opus-5-5`); implementation on Claude Sonnet 5.5 (`claude-sonnet-5-5`) |
| QA-ADR-006 | Authentication in the file-store plugin: scrypt hashes in git-ignored `data/credentials.json`, in-memory sessions with an HttpOnly SameSite=Strict cookie, access checks on every `/api/data` route. Design: `AUTH_DESIGN.md` (D-16..D-23) |
| QA-ADR-005 | Multi-company: one folder per company, every route scoped by `companyId`, templates versioned per company |
