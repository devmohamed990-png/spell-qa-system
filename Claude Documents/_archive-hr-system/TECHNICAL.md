# HR System — Technical Design

**Status:** v0.1 (2026-12-27). Planned with Claude Opus 5.5. Business input: `BRD.md`. Rules: `agentic-ai/.claude/context/business/business-rules.md` (HR-n). Decisions: `IMPLEMENTATION_PLAN.md` (D-n).

## 1. Technology stack (same as the Employee Portal, HR-ADR-001)

| Layer | Choice |
|---|---|
| Backend | Java 21, Spring Boot 4.2.1 (Spring MVC, Data JPA, Security, Validation, Actuator), Spring Session JDBC, ShedLock |
| Database | PostgreSQL 16, Liquibase SQL changelogs |
| API | REST, OpenAPI 3.1 contract-first; `openapi-generator-maven-plugin` 7.28.0 (`spring`, `interfaceOnly`); RFC 9457 problems |
| Frontend | React 19, TypeScript, Vite, Tailwind CSS v4, React Router, TanStack Query, React Hook Form + Zod, react-i18next, Headless UI, lucide-react, recharts |
| API client | orval, from a pinned copy of the contract |
| Tests | JUnit 5, Mockito, AssertJ, ArchUnit; Vitest + Testing Library; Playwright |
| Packaging | Maven, npm, Docker (temurin JRE, nginx) |

## 2. Architecture (HR-ADR-002)

```
[Browser: hr-system-fe]
      | SESSION cookie + X-XSRF-TOKEN
[hr-system-ms] ---- POST /api/v1/auth/authenticate ----> [Smart Inventory ERP]
      |                                   ^
 [PostgreSQL hr_system]                   | (sign-in only)
      ^
      | GET/POST /api/v1/integration/**  (X-Integration-Key)
[Employee Portal] (later phase)
```

### 2.1 Modules
| Module | Responsibility | Rules |
|---|---|---|
| `identity` | ERP sign-in, local dev mode, users, session, forced password change, `/auth/**`, `/me/preferences`, admin users | HR-1/2/3 |
| `role` | Roles, permission catalogue, permission checks | permissions.md |
| `settings` | Settings (jsonb rows), public settings | HR-7/24 |
| `license` | Installation ID `HR-…`, verifier (same public key as portal/ERP), filter, endpoints | D-11 |
| `audit` | Append-only audit, query | HR-23 |
| `organization` | Departments, job titles, locations | HR-4/5/6 |
| `employee` | Employee record, personal data, emergency contacts, employee number, sensitive masking | HR-7/8/9/10 |
| `lifecycle` | Actions, validation, apply now or schedule, daily job, history | HR-11..15 |
| `document` | Employee documents, expiry state | HR-24 |
| `calendar` | Holidays, working-day calculator | HR-18 |
| `leave` | Leave types, balances, records, adjustments, year opening, day count | HR-16..22 |
| `dashboard` / `report` | Read models | HR-24 |
| `integration` | Key filter, portal API, idempotency store | HR-25/26 |

### 2.2 Package layout
Base package `com.hrsystem`. One package per module; inside: entities, repositories, services, resources (`*Resource` implementing generated `*Api` interfaces), mappers. Generated code: `com.hrsystem.web.api` (interfaces) and `com.hrsystem.web.api.dto`. Config in `src/main/resources/config/` (`application.yml`, `-dev`, `-prod`), Liquibase `config/liquibase/master.xml` + `changelog/NNN-name.sql`, messages `i18n/messages_{ar,en}.properties`.

## 3. Lifecycle actions (HR-ADR-005)
- `POST /employees/{id}/actions` validates the type's allowed fields (D-6), the employee version, status rules (HR-11), references (active), manager rule (HR-4) and termination rule (HR-13), and computes `changes` against the current values (HR-15).
- `effectiveDate ≤ today` → apply in the same transaction: update the employee through `EmployeeEmploymentWriter`, write the action APPLIED, audit.
- Later dates → SCHEDULED. `ApplyScheduledActionsJob` (ShedLock, daily 00:05 and at start-up) applies due actions in effective-date order, revalidating; a failure cancels the action as `system` with the reason in `note`/audit (HR-12/14).
- TERMINATION sets status TERMINATED, terminationDate = effectiveDate, reason; clears department head references to the employee. REHIRE sets ACTIVE, new hireDate, clears termination fields.

## 4. Data model
Tables (all with `created_at`, `updated_at`; `version bigint` where edited):
`app_user`, `role`, `role_permission`, `user_role`, `setting`, `license_installation`, `audit_event`,
`department`, `job_title`, `location`,
`employee` (+ unique `employee_number`, unique lower(`username`)), `emergency_contact`, `employee_number_seq`,
`lifecycle_action` (payload jsonb, changes jsonb),
`employee_document`,
`holiday`, `leave_type` (tiers jsonb), `leave_year`, `leave_balance` (unique employee+type+year), `leave_record` (+ `leave_record_seq` per reference), `leave_adjustment`,
`integration_request` (unique idempotency_key),
`spring_session*`, `shedlock`.

LocalizedText columns are `jsonb` (`{"ar": "...", "en": "..."}`), as in the portal. Leave day values are `numeric(6,1)`.

The application DB user gets no UPDATE/DELETE on `audit_event` in production (documented in the deployment notes; dev uses one user).

## 5. API
Contract: `hr-system-ms/src/main/resources/static/open-api-contracts/hr-system-ms.yml` (65 operations). Prefix `/api/v1`. Problem codes are listed per operation. Health: `/actuator/health`.

## 6. Security
- **Sign-in (D-4):** the backend posts the credentials to the ERP `POST {ERP_BASE_URL}/api/v1/auth/authenticate`, reads the user (id, username, name, role, must-change flag), revokes the refresh token, and creates a Spring Session JDBC session. Cookie `SESSION` (`HttpOnly`, `SameSite=Lax`, `Secure` in prod via `COOKIE_SECURE`); CSRF cookie `XSRF-TOKEN` (SPA mode). The ERP access token is kept in the session only while a forced password change is pending. ERP down → 503 `ERP_UNAVAILABLE`. Copy `ErpAuthClient` and the forced-change flow from the portal.
- **Local mode** (`APP_ERP_ENABLED=false`, dev/e2e only): seeded local users with BCrypt hashes; the seed password comes from env `HR_DEV_SEED_PASSWORD` (no default; without it no local users are seeded).
- **Authorization:** permission checks in services (`PermissionChecker`), `@PreAuthorize` on resources where simple. No roles → 403 `NO_ACCESS` (HR-1).
- **Integration:** `IntegrationKeyFilter` on `/api/v1/integration/**` only; constant-time comparison with env `HR_INTEGRATION_KEY`; empty → 503 `INTEGRATION_DISABLED`. These requests have no session and no CSRF.
- **License:** `LicenseFilter` before security; every `/api` path except `/api/v1/license/**`, `/api/v1/settings/public`, `/api/v1/auth/**` answers 403 `LICENSE_REQUIRED` while unlicensed.
- **Secrets:** environment only (`DB_PASSWORD`, `HR_INTEGRATION_KEY`, `ERP_BASE_URL`). Nothing secret in the repository.
- **Personal data:** sensitive fields masked by permission; logs carry ids and correlation ids (`X-Correlation-Id`, MDC).

## 7. Integration with the Employee Portal (next phase on the portal side)
- The portal adds an `HrSystemDirectory` implementing its `EmployeeDirectoryPort`, fed by `GET /integration/employees?updatedSince=` (every few minutes) and `GET /integration/departments`, mapping by `employeeNumber` and linking accounts by `username`.
- The portal's leave request type posts the approved leave with `POST /integration/leave-records` (Idempotency-Key = portal request reference + attempt-independent suffix) and cancels with `/integration/leave-records/cancel`.
- Onboarding (ERP login creation, portal D-14) stays in the portal until Q6 is decided.

## 8. Frontend
- Repo folder `hr-system-fe`. Dev server 5174, proxy `/api` → 8095 (same-origin cookies).
- Routes: `/login`, `/change-password`, `/activate` (license), `/no-access`, `/` (dashboard), `/employees`, `/employees/new`, `/employees/:id` (tabs: overview, employment history, documents, leave), `/organization/departments`, `/organization/job-titles`, `/organization/locations`, `/leave/records`, `/leave/types`, `/leave/years`, `/leave/holidays`, `/reports/headcount`, `/reports/movements`, `/reports/documents`, `/reports/leave`, `/admin/users`, `/admin/roles`, `/admin/settings`, `/admin/audit`.
- Design system copied from the portal (D-10): slate-teal sidebar, tokens, IBM Plex fonts, cards, pill status tags; Arabic default RTL.

## 9. Testing (D-14)
| Level | Tooling | Scope |
|---|---|---|
| Backend unit | JUnit 5, Mockito, AssertJ | Every HR-n rule; leave math; lifecycle validation; idempotency |
| Architecture | ArchUnit | Module boundaries |
| Frontend unit | Vitest + Testing Library | Forms, masking, permissions-driven UI, CSV export |
| E2E | Playwright | Sign-in (local mode), hire → transfer → terminate, leave record and balance, document alert, conflict |

Integration tests with Testcontainers are out of scope (same user decision as the portal).

## 10. Non-functional baseline
p95 reads < 500 ms at 5,000 employees (indexes on employee status, department, manager, names; on leave_record employee+dates; on documents expiry). Pagination on every list.

## 11. AI-assisted development (HR-ADR-007)
| Activity | Model | How |
|---|---|---|
| Planning, architecture, contract, reviews | Claude Opus 5.5 (`claude-opus-5-5`) | `opusplan` in plan mode; `architect` agent `model: opus` |
| Implementation | Claude Sonnet 5.5 (`claude-sonnet-5-5`) | `opusplan` outside plan mode; agents `model: sonnet` |

`agentic-ai/.claude/settings.json` pins the aliases with `ANTHROPIC_DEFAULT_OPUS_MODEL` / `ANTHROPIC_DEFAULT_SONNET_MODEL`.

## 12. Architecture decision records
| ADR | Decision | Status |
|---|---|---|
| HR-ADR-001 | Spring Boot + React/TypeScript/Tailwind (portal stack) | Accepted (user: "same design and implementation way", 2026-12-27) |
| HR-ADR-002 | Modular monolith `hr-system-ms` | Accepted |
| HR-ADR-003 | Contract-first OpenAPI, generated interfaces + orval | Accepted |
| HR-ADR-004 | ERP sign-in + own BFF session | Accepted |
| HR-ADR-005 | Effective-dated lifecycle actions, daily apply job | Accepted |
| HR-ADR-006 | Pull-based portal integration with idempotent writes; no broker, no outbox | Accepted |
| HR-ADR-007 | Opus 5.5 plans, Sonnet 5.5 implements | Accepted (user, 2026-12-27) |
| HR-ADR-008 | Spell license scheme, installation ID `HR-…` | Accepted |
