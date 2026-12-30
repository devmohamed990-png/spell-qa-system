# User Flows

| Id | Flow | Steps | Rules |
|---|---|---|---|
| F1 | Sign in and choose company | `/login`: username + password → if `mustChangePassword`, F11 first → company picker (skipped with one membership) → company dashboard. Switch company from the sidebar; sign out from the user menu | QA-20, QA-21, QA-30, QA-31 |
| F2 | Register and score a consignment | Consignments → New → step 1 material and batches (RM code picker fills the name) → step 2 supplier, manufacturer, dates → step 3 QC decision and template criteria (option cards with points; the decision-linked criterion is set and locked; live score ring, points and %) → Save (written to JSON) → detail | QA-1..QA-7, QA-23 |
| F3 | Print a consignment sheet | Detail → Print → company form view (logo, title, code, issue) → browser print A4 | BR-006 |
| F4 | Evaluate a supplier | Evaluations → New → supplier, RM code (or all), period, include unscored → live sheet (lines, sum, batches, average, band, incomplete count) → Save draft → Submit | QA-10..QA-14 |
| F5 | Approve or return | Evaluations "Submitted" → open → Approve, or Return with comment → officer edits and resubmits | QA-15 |
| F6 | Dashboard | KPIs (lots, conform rate, rejects, unscored decisions, average %, suppliers by band), decision donut, band split, top suppliers, origin countries, expiring materials, recent rejects | BR-013 |
| F7 | Report and export | Reports → choose → filters → table → Export to Excel (.xlsx) | BR-014 |
| F8 | Company data management | Settings → Data → Export JSON bundle / Import bundle (validate, preview counts, confirm) / Reset to seed | QA-19 |
| F9 | Create a company workspace | Platform → Companies → New: 1 details (name, short name, id slug, department, QC pattern) → 2 branding (logo, colour with contrast check, live preview) → 3 template (library: Pharma RM standard 100 / blank; edit criteria, decisions, bands) → 4 forms (titles, codes, issue) → 5 users and roles → Create (folder and JSON files written) → open company | QA-27..QA-29 |
| F10 | Import a spreadsheet | Company → Import → upload XLSX/CSV → choose sheet → map columns (auto-match by header) → map decision values → preview with row errors → import valid rows (suppliers created as needed) → summary | QA-24 |
| F11 | Change password | Forced (first sign-in or after an admin set it: only this screen, explanation, sign out) or voluntary (user menu): current, new, confirm, live policy checklist → saved → continue | QA-32..QA-34 |
| F12 | Manage users (admin) | Platform → Users → New user (name, title, username, temporary password with Generate/copy, companies and roles, platform admin) / Edit / Roles / Set password (user must change it at next sign-in) / Deactivate / Unlock | QA-35..QA-38 |
| F13 | Edit a company (platform admin) | Platform → Companies → Edit (card menu or row action) → tabs Details / Branding / Forms (same editors as company settings) + active switch; id read-only; Template opens the company's template editor → Save (written to `company.json`, platform index synced) | BR-032, QA-27..QA-29 |
