# Spell QA: Test Plan (MVP v0.1.0)

Levels: **unit** (Vitest) for `src/domain`, `src/data` and `server/json-file-store`; **component** (Vitest + Testing Library) for forms and sheets. No e2e in the MVP (optional Playwright later).

Test names cite the rule id: `it('QA-11 / R-7: 80 is Accepted', ...)`.

| Rule | What is tested | Level |
|---|---|---|
| QA-1 / R-1 | QC number pattern parse/format per company, uniqueness on save, next number | unit |
| QA-2 / R-2 | Exp. after Mfg.; both required on create | unit (zod) |
| QA-3 / R-3 | Decision link: ADWIA Conform → Quality 50, Reject → 0, Hold → unscored; the form updates the linked criterion and locks it | unit + component |
| QA-4 / R-4 | ADWIA template options and points exactly as FQA-P-050/03 | unit |
| QA-5 / R-5 | Total points, max points, percent, completeness, for ADWIA and Nova templates | unit + component |
| QA-10 / R-6 | Average over batches; supplier + RM code + period filters; empty set → no band | unit |
| QA-11 / R-7 | ADWIA bands: 80 → Accepted, 79.99 → Conditional, 60 → Conditional, 59.99 → Rejected | unit |
| QA-12 / R-8 | Unscored decisions count 0 by default, excluded when the option is off | unit |
| QA-14, QA-15 / R-9 | Snapshot unchanged after a consignment edit; only QA_MANAGER approves; return needs a comment; approved read-only | unit + component |
| QA-20 | Permissions per role and company; forbidden URL shows Forbidden | component |
| QA-21 / R-13 | A user cannot open a company they do not belong to; data of one company never appears in another | component |
| QA-22 / R-14 | Template change creates a new version; old consignments keep their points | unit |
| QA-23 | File store: atomic write, revision conflict 409, invalid companyId rejected, invalid body 400, seed copied on first start, data persists after restart | unit (temp dir) |
| QA-19 | Export → import round trip identical; invalid bundle rejected without changing files; reset restores the seed | unit |
| QA-24 | Spreadsheet import: column mapping, row errors shown, valid rows imported | unit + component |
| QA-25 | ADWIA seed integrity: 500 lots, 490/9/1, score sum equals the workbook | unit |
| QA-30..QA-38 | Sign-in, lockout, password policy, forced change gate (server 403 + UI redirect), change password, admin create / set password / unlock, last admin, QA_MANAGER limited to own company, API access checks (401/403 per role) | unit (server, temp dir) + component |
| QA-40..QA-44 | License: valid / tampered / other installation / expired / perpetual keys (test key pair), gate 403 on every API except license endpoints, activation rules (anyone while unlicensed, platform admin to replace), status and days left, expiry banner at ≤ 30 days, private key absent from the repo | unit (server, temp dir) + component |
| QA-26 | Excel export: a valid .xlsx (zip signature), one header row, numbers and dates as typed cells, Arabic text intact, sheet right-to-left in Arabic, file name `<company>-<page>-yyyymmdd.xlsx` | unit |
