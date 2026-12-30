# Business Requirements Document (BRD)
## HR System (Spell ERP suite)

| Item | Value |
|---|---|
| Document | HR System BRD |
| Version | 0.2 (draft for business review) |
| Date | 2026-12-27 |
| Prepared by | Claude Opus 5.5 (planning), for Spell Software |
| Status | Draft. v1.0.0 is built on the proposed defaults in section 15; the business still has to sign off |

### Document history
| Version | Date | Change |
|---|---|---|
| 0.2 | 2026-12-27 | R-13: a renewed document supersedes the older document of the same type (user report: a renewed iqama was still listed as expiring) |
| 0.1 | 2026-12-27 | First draft. Written from the Employee Portal BRD v0.3 (which names the HR System as the system of record) and the current state of the Smart Inventory ERP and the Employee Portal |

---

## 1. Executive summary

The Spell ERP suite has two products today:
- **Smart Inventory ERP**: inventory, sales and the user accounts that every product signs in with;
- **Employee Portal**: the employee channel for HR requests and configurable approval workflows.

The Employee Portal BRD says that an **HR System** owns employee master data, the organization, the reporting line, eligibility and HR transactions. That system does not exist yet. The portal therefore keeps a temporary employee directory of its own (Portal decision D-1).

This BRD defines that HR System. It is a back-office application for the HR team. It is the **system of record** for:
- employees and their employment records;
- the organization structure (departments, job titles, locations);
- identity documents and their expiry dates;
- leave entitlements and balances.

It exposes an integration API so that the Employee Portal can read this data and post approved leave back.

## 2. Business background

- HR data is kept today in the portal's admin screens. The portal is an employee-facing request tool, not an HR register: it has no employment history, no documents, no leave balances and no organization tree.
- Leave requests are approved in the portal, but no balance exists anywhere, so approvers cannot see what is left and nothing is deducted.
- Expiring residence permits, passports and contracts are tracked outside the system. A missed expiry is a legal and operational risk.
- Every Spell product signs in through the ERP (Portal decision D-13). The HR System follows the same rule.

## 3. Business objectives

| # | Objective |
|---|---|
| O-1 | One authoritative employee register for the whole suite |
| O-2 | A complete, dated employment history (hire, transfer, promotion, status change, termination) |
| O-3 | No missed document or contract expiry |
| O-4 | Correct leave balances, updated automatically from approved portal requests |
| O-5 | Headcount and movement reporting without spreadsheets |
| O-6 | The same sign-in, look and feel, languages and licensing as the other Spell products |

### 3.1 Success measures (proposed)
- 100% of active employees exist in the HR System with a department, job title and manager, where applicable.
- Every document with an expiry date shows on the dashboard at least 60 days before it expires (default window).
- A leave approved in the portal is reflected in the HR balance within 15 minutes (after the portal integration phase).
- Headcount by department and the joiners and leavers report can be produced in under 1 minute.

## 4. Scope

### 4.1 In scope (v1.0.0)
1. Sign-in through the ERP; HR roles and permissions; first-administrator bootstrap.
2. Organization: departments (tree, head), job titles, work locations.
3. Employee master record: personal, contact, identity and employment data; emergency contacts.
4. Employment lifecycle actions (effective-dated): hire, transfer, promotion or job change, status change, termination, rehire.
5. Identity and employment documents with expiry tracking and alerts.
6. Leave management: leave types and policies, yearly balances, recording leave, adjustments, opening a new leave year with carry-forward, holiday calendar for counting days.
7. Integration API for the Employee Portal: employee and organization reads (full and incremental), leave balances, posting leave taken or cancelled (idempotent).
8. Dashboard with alerts; reports (headcount, joiners and leavers, document expiries, leave balances) with CSV export.
9. Audit log of every change.
10. Licensing (same scheme as the ERP and the portal), Arabic (default, RTL) and English, Spell Software branding.

### 4.2 Out of scope (unless separately approved)
- Payroll, salaries, allowances, bank details, end-of-service calculation.
- Attendance, time sheets, shifts.
- Recruitment, performance management, training.
- Employee self-service (that is the Employee Portal's job).
- Approval workflows inside the HR System (approvals happen in the portal).
- Scanned copies of documents (v1.1 candidate, Q7).
- The Employee Portal changes that make the portal read from the HR System (separate phase, see section 8.8).

## 5. Stakeholders and user groups

| Group | Uses the HR System to |
|---|---|
| HR administrator | Configure roles, users, settings, leave policies; everything HR officers do |
| HR manager | Maintain all employee data including sensitive fields; run reports |
| HR officer | Maintain employees, lifecycle actions, documents and leave |
| HR viewer | Read employee and organization data (no sensitive fields) |
| Auditor | Read the audit log and reports |
| Employee Portal (system) | Read employee data, post leave |
| Employees and managers | Not direct users. They use the Employee Portal |

## 6. System context and ownership

| Data or outcome | System of record |
|---|---|
| User accounts and passwords | Smart Inventory ERP |
| Employee master data, organization, reporting line, employment status, documents, leave balances | **HR System** |
| HR requests, approval workflows, tasks, request audit | Employee Portal |
| Inventory, sales | Smart Inventory ERP |

Source-of-truth principle: other systems never overwrite HR master data. They read it and ask for changes through the portal's request workflows; HR applies the change in the HR System.

## 7. High-level business requirements

| Id | Requirement | Priority |
|---|---|---|
| BR-001 | Users sign in with their ERP username and password. The HR System keeps no passwords. | Must |
| BR-002 | Access is controlled by HR roles built from a fixed permission catalogue. A signed-in user without a role sees nothing. | Must |
| BR-003 | Maintain departments as a tree with an optional head, plus job titles and work locations, in Arabic and English. | Must |
| BR-004 | Maintain one master record per employee with a unique, system-generated employee number. | Must |
| BR-005 | Sensitive personal data (national ID or iqama number, birth date, marital status) is visible only with a dedicated permission and is masked otherwise. | Must |
| BR-006 | Every change to employment (department, job, manager, status, type) is made through a dated lifecycle action and kept in the employment history. | Must |
| BR-007 | Lifecycle actions can be dated in the future and apply automatically on their effective date. | Should |
| BR-008 | The reporting line (manager) cannot form a loop. | Must |
| BR-009 | Record identity and employment documents with expiry dates and show alerts before expiry. | Must |
| BR-010 | Leave types have configurable yearly entitlement, service-year tiers, carry-forward limit, day-counting method and negative-balance rule. | Must |
| BR-011 | Each employee has a balance per leave type and year: entitlement, carried forward, adjustments, taken, available. | Must |
| BR-012 | HR can record leave, cancel recorded leave and post signed adjustments with a reason. | Must |
| BR-013 | Leave days are counted on working days (weekend days and holidays excluded) unless the leave type counts calendar days. | Must |
| BR-014 | The Employee Portal reads employees, departments and balances, and posts leave through an authenticated, idempotent integration API. | Must |
| BR-015 | Dashboard with headcount figures and alerts: documents expiring, probation ending, contracts ending, scheduled actions. | Must |
| BR-016 | Reports: headcount, joiners and leavers, document expiries, leave balances; CSV export. | Should |
| BR-017 | Every create, change and action is recorded in an append-only audit log, without sensitive values. | Must |
| BR-018 | Concurrent edits do not silently overwrite each other. | Must |
| BR-019 | Arabic (default, right-to-left) and English, chosen per user. | Must |
| BR-020 | The product runs only with a valid Spell license, like the ERP and the portal. | Must |

## 8. Functional requirements

### 8.1 Sign-in, users and roles
- Sign-in posts the credentials to the ERP. If the ERP accepts them, the HR System opens its own session. ERP unavailable means sign-in is unavailable (no local fallback in production).
- A temporary ERP password must be changed before anything else, as in the portal (forced change screen).
- The HR System keeps a user record per ERP user who has signed in: username, display name, language, roles, enabled.
- On a new installation, the first ERP administrator who signs in becomes HR administrator (bootstrap). After that, only HR administrators grant roles.
- System roles (seeded, not deletable): HR administrator, HR manager, HR officer, HR viewer, auditor. Administrators can create more roles from the permission catalogue.

### 8.2 Organization
- **Departments**: code (unique), name (ar and en), parent department (optional, no loops), head (an active employee, optional), active flag. A department with active employees or active child departments cannot be deactivated.
- **Job titles**: code, name (ar and en), grade (free text, optional), active.
- **Locations**: code, name (ar and en), city, active.

### 8.3 Employee master record
- **Identity**: employee number (generated, prefix configurable), full name in Arabic and English (first, family), gender, nationality, birth date (sensitive), marital status (sensitive), national ID or iqama number (sensitive), photo (not in v1).
- **Contact**: work email, mobile, personal email, address.
- **Employment**: hire date, employment type, employment status, department, job title, location, manager, probation end date, contract end date (fixed-term), username (the ERP login name, optional, unique; used to link portal and ERP accounts).
- **Emergency contacts**: name, relationship, phone (one or more).
- Personal and contact fields are edited directly (audited). Employment fields change only through lifecycle actions (BR-006).

### 8.4 Employment lifecycle actions
| Action | Changes | Notes |
|---|---|---|
| Hire | Creates the employee; sets every employment field | Status ACTIVE |
| Transfer | Department, location and/or manager | |
| Job change / promotion | Job title (and grade) | |
| Status change | ACTIVE, ON_LEAVE or SUSPENDED | Not TERMINATED |
| Termination | Status TERMINATED; termination reason; last working day | Manager of others: their reports must be reassigned first (Q5) |
| Rehire | Status ACTIVE again, new hire date | Same employee number |
| Contract change | Employment type, contract end date, probation end date | |

- Each action has an effective date and a free-text note. An action dated today or earlier applies at once; a later date leaves it SCHEDULED until a daily job applies it. A scheduled action can be cancelled before it applies.
- The employment history lists every applied action with before and after values, the actor and the time.

### 8.5 Documents
- Types: national ID, iqama (residence permit), passport, visa, work permit, driving licence, employment contract, other.
- Fields: type, number, issuing country or authority, issue date, expiry date, note.
- Alert window per installation (default 60 days). Expired and expiring documents show on the dashboard and in the expiry report.
- **Renewal (v0.2):** a newer document of the same type replaces the older one. Only the current document of each type (latest expiry date; no expiry date counts as latest) raises alerts and appears in the expiry report. Older ones stay in the employee record as history, marked "Superseded". Type "Other" is never superseded.

### 8.6 Leave management
- **Leave types**: code, name (ar and en), paid flag, yearly entitlement days, service-year tiers (for example "after 5 years: 30 days"), maximum carry-forward days, counting method (working days or calendar days), negative balance allowed, active.
- **Balances** per employee, leave type and year: entitlement (from the policy, prorated in the hire year), carried forward, adjustments, taken, available = entitlement + carried forward + adjustments − taken.
- **Leave records**: employee, type, start, end, days (computed), source (HR or PORTAL), reference, note, status RECORDED or CANCELLED. Cancelling gives the days back.
- **Adjustments**: signed number of days with a mandatory reason.
- **Open leave year**: HR opens a new year for all employees; carry-forward = min(available at year end, the type's carry-forward limit).
- **Holiday calendar**: weekend days (installation setting) and dated holidays, used for counting working days.

### 8.7 Dashboard, alerts and reports
- Dashboard: active headcount, on leave, joiners and leavers this month, departments; alerts for documents expiring or expired, probation ending in 30 days, contracts ending in 60 days, scheduled lifecycle actions in the next 30 days.
- Reports: headcount by department, location, type, nationality and status; joiners and leavers for a period; document expiries; leave balances by department and type. Each report exports to CSV.

### 8.8 Integration with the Employee Portal
- The HR System offers a server-to-server API protected by an integration key shared with the portal (no default value; empty means the API is off).
- Reads: employees (full list or changes since a time, including terminated employees), one employee by number or username, departments, leave balances for an employee and year.
- Writes: post leave taken (from an approved portal request) and post a cancellation. Each post carries an idempotency key, so a retry never deducts twice.
- **The portal side is a separate phase.** In that phase the portal replaces its local directory with an HR adapter and posts approved leave. Until then the two directories are independent.

### 8.9 Audit
- Every create, change, action, sign-in, role grant and integration write is audited: who, what, when, outcome, correlation id.
- Sensitive values are never written to the audit log; the record says that the field changed.
- Audit records cannot be edited or deleted by the application.

### 8.10 Licensing, language and branding
- Same license scheme as the ERP and the portal: installation id `HR-…`, activation screen, every API blocked until a valid license is activated, warning 14 days before expiry.
- Arabic is the default language (right to left); English is available. Configuration names are stored in both languages.
- Copyright Spell Software in the UI and a proprietary LICENSE file.

## 9. Business rules

| Id | Rule |
|---|---|
| R-1 | Employee numbers are unique and never reused. |
| R-2 | The ERP username, when set, belongs to one employee only. |
| R-3 | A manager must be an active employee and cannot be the employee or anyone below them in the reporting line. |
| R-4 | A department cannot be its own ancestor. |
| R-5 | Employment fields change only through lifecycle actions. |
| R-6 | A terminated employee can only be rehired; no other action applies. |
| R-7 | A leave record cannot overlap another recorded leave of the same employee. |
| R-8 | A leave that makes the available balance negative is refused unless the leave type allows it. |
| R-9 | Leave cannot be recorded for a terminated employee for dates after the last working day. |
| R-10 | The same integration idempotency key always returns the first result and changes nothing more. |
| R-11 | Sensitive fields are returned only to users with the sensitive-data permission (masked otherwise) and never to the integration API. |
| R-12 | Audit records are append-only. |
| R-13 | For each employee and document type except Other, only the current document (latest expiry date; no expiry = latest) counts for expiry alerts and reports; older ones are superseded (v0.2). |

## 10. Data requirements
- Personal data is classified **sensitive** (national ID or iqama number, birth date, marital status) or **personal** (names, contact data). Sensitive values are masked in the UI unless permitted, never logged and never sent to the portal.
- Retention of terminated employees' records: kept (Q8).
- Synthetic data only in development and tests.

## 11. Non-functional requirements (proposed)
- p95 read latency under 500 ms with 5,000 employees.
- Available during business hours at 99.5%.
- Web UI meets WCAG 2.2 AA; works on desktop and tablet.
- Self-hosted Docker installation, like the other Spell products.
- Secrets (database password, integration key) come from the environment only.

## 12. Assumptions, dependencies, constraints
- The ERP is running and reachable for sign-in.
- The portal will adopt the integration API in a later phase.
- One company per installation (no multi-company in v1).
- One holiday calendar per installation (Q4).

## 13. Risks
| Risk | Mitigation |
|---|---|
| Two employee directories (portal and HR) drift before the portal phase | Plan the portal phase next; the username field links the records |
| Leave rules differ from the defaults used | All entitlement rules are configuration, not code; open questions list the defaults |
| Sensitive data exposure | Permission-based masking, no sensitive data in logs, audit or integration payloads |

## 14. Acceptance criteria (v1.0.0)
- Each BR in section 7 is implemented or explicitly deferred in the implementation plan.
- An HR officer can hire an employee, transfer, promote, change status and terminate them, and the history shows every step.
- A document due to expire within the window shows on the dashboard.
- Recording leave updates the balance; the portal API posts leave idempotently.
- Arabic and English screens are complete; the product is blocked without a license.

## 15. Open questions (proposed defaults used in v1.0.0)
| # | Question | Default in v1.0.0 |
|---|---|---|
| Q1 | Yearly entitlement and tiers for annual leave | Annual 21 days, 30 after 5 years of service (seed data, editable) |
| Q2 | Proration in the hire year and rounding | Prorated by days remaining in the year, rounded to the nearest 0.5 day |
| Q3 | Carry-forward limit | Annual leave: up to 10 days (seed, editable) |
| Q4 | One calendar or one per location | One calendar; weekend Friday and Saturday |
| Q5 | Terminating a manager who still has reports | Refused until the reports are moved to another manager |
| Q6 | Should the HR System create ERP logins (today the portal does, Portal D-14)? | No in v1; the portal keeps onboarding until the portal phase |
| Q7 | Scanned document copies | Not in v1 |
| Q8 | Retention of terminated employees' data | Kept indefinitely |
| Q9 | Employee number format | Prefix `EMP-` plus 6 digits |
| Q10 | Who may see sensitive data | HR administrator and HR manager |

## 16. Approval
| Role | Name | Decision | Date |
|---|---|---|---|
| Business owner | `TODO:` | | |
| HR lead | `TODO:` | | |

## Appendix A: glossary
| Term | Meaning |
|---|---|
| Employee number | The permanent HR identifier of an employee (for example `EMP-000123`) |
| Lifecycle action | A dated change to employment: hire, transfer, job change, status change, contract change, termination, rehire |
| Effective date | The date from which a lifecycle action applies |
| Scheduled action | A lifecycle action dated in the future, waiting to be applied |
| Leave year | A calendar year for which an employee has a balance per leave type |
| Carry-forward | Unused days moved to the next leave year, up to the type's limit |
| Integration key | The shared secret that the portal uses to call the HR integration API |
| Idempotency key | A key that makes a repeated integration post safe |
