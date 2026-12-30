# HR System Test Plan

Owner: principal QA engineer (Claude Sonnet 5.5). Business rules: `agentic-ai/.claude/context/business/business-rules.md` (HR-1..HR-27). Flows: `user-flows.md` (F1..F9). Strategy follows TECHNICAL.md section 9 and the Employee Portal plan.

## 1. Scope
In scope: every HR-n rule, flows F1..F8, permission-driven UI, sensitive-data masking, optimistic locking, Arabic/English and RTL/LTR.
Out of scope (user decision, same as the portal): integration tests with Testcontainers/a database; load tests; the portal side of F9 (only the HR API contract is tested, by unit tests).

## 2. Levels and tooling
| Level | Tooling | Location | Gate |
|---|---|---|---|
| Backend unit | JUnit 5, Mockito, AssertJ, fixed `Clock`, synthetic data | `hr-system-ms/src/test/java/**` | `mvn verify` (121 tests at the time of writing) |
| Architecture | ArchUnit | `arch/ModuleBoundaryTest` | `mvn verify` |
| Frontend unit | Vitest, Testing Library, jsdom | `hr-system-fe/src/**/*.test.ts(x)` | `npm run test` (47 tests) |
| Static | TypeScript strict, ESLint | `hr-system-fe` | `npx tsc -b`, `npm run lint` |
| E2E | Playwright (Chromium) against the running dev stack | `hr-system-fe/e2e/*.spec.ts` | `npm run e2e` |

Every backend test cites its rule in `@DisplayName("HR-n / R-n: ...")`.

## 3. Environments
| Item | Value |
|---|---|
| Frontend dev server | `E2E_BASE_URL`, default `http://localhost:5174` (Vite proxies `/api` to the backend) |
| Backend | `http://localhost:8095`, profile `dev`, local-account mode (`APP_ERP_ENABLED=false`), seeded demo data |
| Users | `admin`, `manager`, `officer`, `viewer`, `auditor` (HR_ADMIN, HR_MANAGER, HR_OFFICER, HR_VIEWER, AUDITOR); shared password in `E2E_PASSWORD` (environment only, never committed) |
| License | The installation must be licensed (`GET /api/v1/license` -> `licensed: true`); otherwise every API answers 403 `LICENSE_REQUIRED` and the authenticated specs cannot run. No bypass exists or is added. |
| Data | Specs create synthetic records with unique timestamp suffixes in the shared dev DB and never delete seed data. The no-access spec removes the roles of `auditor` for its duration and restores them in `finally`. |
| Servers | Started and stopped by the developer session; the specs never start or stop them. |

Run: `set E2E_PASSWORD=...` then `npm run e2e` in `hr-system-fe` (see `e2e/README.md`). Specs that need the password skip themselves when it is missing; the login-page specs run without it.

## 4. Rule coverage matrix
Legend: U = backend unit, F = frontend unit, E = e2e spec (file in `hr-system-fe/e2e`). "Written" e2e specs are type-checked and linted; their run status is in section 6.

| Rule | Backend unit (class: scenario) | Frontend unit | E2E | Gaps |
|---|---|---|---|---|
| HR-1 no role -> NO_ACCESS | `HrUserFilterTest` (blocked, open paths, with role); `UserServiceTest` (new user has no roles); `AuthServiceTest` (sign-in, bad credentials); `ErrorHandlingTest` (NO_ACCESS texts ar/en) | `nav.test` (no permissions -> no menu) | `01` no-access page and 403 NO_ACCESS on the API | none |
| HR-2 first ERP ADMIN bootstrap | `UserServiceTest` (bootstrap, no bootstrap), `AuthServiceTest` | - | - (ERP mode not available locally) | ERP path only unit tested |
| HR-3 last admin | `UserServiceTest` (LAST_ADMIN, allowed with another admin) | - | - (deliberately not driven: it would risk disabling the only dev admin) | no UI test |
| HR-4 manager / head validity | `EmployeeRulesTest`, `EmployeeServiceTest` (terminated manager, manager below employee), `OrganizationServiceTest` (INVALID_HEAD) | `EmployeePicker` hides terminated (no unit test) | `03` (manager chosen by picker is not covered) | UI picker filter untested |
| HR-5 department cycle | `OrganizationServiceTest` (own ancestor, update under descendant) | `tree.test` (descendants cannot become parent) | - | none |
| HR-6 in-use deactivation | `OrganizationServiceTest` (employees, child departments, job titles, locations) | - | `06` department in use refused, then allowed after transfer | job title and location only unit tested |
| HR-7 employee number | `EmployeeRulesTest` (format), `EmployeeServiceTest` (prefix) | - | `02` generated number format and increasing, distinct | DB sequence and "prefix change affects new only" not testable without a DB |
| HR-8 username unique | `EmployeeServiceTest` (create, change, case-insensitive) | - | `02` 409 USERNAME_TAKEN (other case) | none |
| HR-9 changes only through lifecycle | `EmployeeServiceTest` (update contract has no employment field, update leaves employment fields), `LifecycleRulesTest` (ACTION_FIELDS_INVALID), `LifecycleServiceTest` (needs lifecycle.manage) | `actions.test` (field sets per type) | `03` | none |
| HR-10 sensitive fields | `EmployeeServiceTest` (absent, visible, 403 on write, integration payload) | `SensitiveField.test` (masked vs visible) | `07` officer masked, manager visible, API field absent, 403 on write; `02` manager enters ID | "never in logs/audit details" only unit tested at the audit helper level |
| HR-11 terminated: only REHIRE | `LifecycleRulesTest` (3 tests), `LifecycleServiceTest` | `actions.test` (HR-11) | `03` terminated employee offers only Rehire | none |
| HR-12 immediate vs scheduled, cancel | `LifecycleServiceTest` (today, past, future, cancel only SCHEDULED, revalidation cancels by system) | `actions.test` (HR-12), `ActionDialog.test` (will-apply hint) | `03` transfer applies at once; future status change scheduled, unchanged, cancelled | none |
| HR-13 manager with reports | `LifecycleServiceTest` (MANAGER_HAS_REPORTS) | - | `03` error, then success after reports terminated | none |
| HR-14 daily apply job | `LifecycleServiceTest` (oldest first, once) | - | - | ShedLock/cron wiring not tested (no DB); documented gap |
| HR-15 before/after, NO_CHANGE | `LifecycleRulesTest` (diff, empty diff), `LifecycleServiceTest` (stores before/after, NO_CHANGE) | `actions.test` (unchanged form has no change) | `03` history shows before/after; API NO_CHANGE | none |
| HR-16 entitlement tiers, proration | `LeaveRulesTest` (tier, proration, rounding) | - | `05` uses the entitlement (no proration) | "recomputed when policy or hire date changes" has no test; open |
| HR-17 year opening | `LeaveRulesTest` (carry-forward, year bounds), `LeaveYearServiceTest` (open, idempotent) | - | - | Leave years page not driven (opening a year changes shared data); open |
| HR-18 working days | `WorkingCalendarTest`, `LeaveRulesTest` (working/calendar days, year span, zero days), `LeaveServiceTest` | `leaveCalc.test` (balance after) | `05` live day count equals the server count | none |
| HR-19 overlap | `LeaveServiceTest` | - | `05` overlap error | none |
| HR-20 balance, allowNegative, cancel returns days | `LeaveRulesTest`, `LeaveServiceTest` (insufficient, negative type, cancel) | `leaveCalc.test` | `05` balance decreases, cancel restores | none |
| HR-21 terminated employee | `LeaveRulesTest`, `LeaveServiceTest` | - | - (Record leave button hidden for terminated; not driven) | no UI test |
| HR-22 adjustments | `LeaveRulesTest`, `LeaveServiceTest` (needs leave.manage, valid amount) | `leaveCalc.test` (form validation) | `05` adjustment needs a reason and changes the balance | none |
| HR-23 audit, one event per change | `AuditServiceTest` (actor, field names only), `EmployeeServiceTest` (update event lists names, never the value), `AuthServiceTest` (failed sign-in audited) | - | - | Audit page not driven; "same transaction" and event-per-operation for leave, settings, roles, integration writes not asserted; open |
| HR-24 dashboard alerts | `ExpiryCalculatorTest` (document state), `AlertWindowTest` (window bounds for documents, probation, contract; ordering and cap of 50) | - | `04` expiring and expired documents appear as alerts; terminated employee has none (API) | The SQL of `DashboardService` and of the reports is not covered (no DB tests). Probation, contract and scheduled-action alerts have no e2e. Open. |
| HR-28 superseded documents | `CurrentDocumentsTest` (ordering: latest expiry, null = latest, issue-date and id tie-breaks, OTHER exempt, types independent; the shared alert/report SQL fragment mirrors the rule), `badges.test.tsx` (Superseded badge, tooltip, ar+en) | - | `04` renewed IQAMA: employee leaves the document-expiry report, old document shows Superseded (API + UI; needs rebuilt backend) | The window-function SQL in `DashboardService` and `ReportService` is covered only by e2e (no DB tests). Open. |
| HR-25 integration key | `IntegrationKeyFilterTest` (disabled 503, invalid 401, valid, exact compare), `IntegrationServiceTest` (404s, incremental read with terminations) | - | - | `updatedSince` SQL not covered |
| HR-26 idempotency | `IntegrationServiceTest` (first, replay, key reuse) | - | - | none |
| HR-27 STALE_VERSION | `EmployeeServiceTest`, `LifecycleServiceTest`, `OrganizationServiceTest`, `UserServiceTest`, `ErrorHandlingTest` | `mutationError.test` (refetch and message) | `08` two sessions: second save refused, nothing written, retry wins; API 409 | none |

Cross-cutting: `ModuleBoundaryTest` (architecture); `MessagesTest` (ar/en message keys); `LicenseVerifierTest`; `i18n.test`, `language.test` (language and direction); `csv.test` (report export); `mutator.test` (CSRF header, problem+json, 401).

## 5. E2E specs (added by QA)
| Spec | Flow | Content |
|---|---|---|
| `01-auth-language` | F1, HR-1 | Arabic default and rtl; switch to English and back, persisted; signed-out redirect; wrong credentials; required fields; admin form sign-in and sign-out; no-role user sees "No access yet" and API 403 NO_ACCESS; language switch while signed in |
| `02-hire-wizard` | F2, HR-7/8/10/15 | Wizard validation, three steps, generated number, sensitive ID visible to manager, history HIRE, duplicate username 409, distinct numbers |
| `03-lifecycle` | F3, HR-11/12/13/15 | Immediate transfer with before/after; future status change scheduled, banner, cancelled; terminate manager with reports (error), then after reports are terminated; terminated offers only Rehire; NO_CHANGE |
| `04-documents-alerts` | F4, HR-24, HR-28 | Add expiring and expired documents, badges, dashboard alerts and link, date-order validation; terminated employee has no alerts |
| `05-leave` | F5, HR-18..22 | Live day count and balance after, record, overlap error, cancel restores the balance, adjustment with reason |
| `06-organization` | F6, HR-6 | Create department, deactivate while in use (error), after transfer succeeds, inactive filter; duplicate code |
| `07-access-and-masking` | F8, HR-10 | Viewer has no admin menus, write buttons or admin routes (server 403 too); auditor sees audit only; admin sees users and roles; masked vs visible sensitive fields |
| `08-conflict` | HR-27 | Two sessions edit the same employee: second save shows the conflict message, nothing written, retry succeeds; API 409 |

Support code: `e2e/support/env.ts` (base URL, password from env, unique names, dates), `api.ts` (cookie + CSRF API client, catalogue lookup, `hire`), `fixtures.ts` (`openAs(user)`: session from an API sign-in injected into a browser context, English UI).

## 6. Execution status
- Static: `npx tsc -b` and `npm run lint` clean; Vitest 47/47; `mvn verify` green.
- E2E: all 26 specs pass (26/26, about 50 s) against the licensed dev stack with `E2E_PASSWORD` set. A first run had 7 failures, all spec problems, no application defects: (1) the form sign-in applies the account's saved language, so the spec now sets English first; (2) the no-access spec restored `auditor` with a stale version because a sign-in bumps the user version (and left the account roleless), now it re-reads the version and defaults to AUDITOR; (3) the scheduled-change banner appears twice on the employee page (header and overview), so the assertion uses `.first()`; (4) the second "record leave" expected the balance of the first one; (5)(6) the forbidden page text is "You do not have access"; (7) the Headless UI dialog root has no box so `getByRole('dialog')` is "hidden", the spec waits for the dialog title instead.
- Observation (not a defect): the scheduled-actions banner is shown twice on the employee page (page header card and Overview tab).

## 7. Open gaps and questions
1. Dashboard and report SQL (HR-24 beyond the date logic, reports) have no automated test below e2e; adding database tests is out of scope by decision. Mitigation: `AlertWindowTest` for the date logic (extracted into `AlertWindow`), e2e for documents.
2. HR-16 recomputation on policy or hire-date change, HR-17 UI, HR-23 coverage per operation, HR-14 scheduler wiring: no tests; need a decision whether a thin DB-less test is wanted.
3. Probation, contract and scheduled-action alerts: no e2e (needs controlled dates; the document alert is covered).
4. ERP sign-in (HR-2, temporary password screen) cannot be exercised in local mode.
