# Overview

**Product:** Spell QA (QA System) v0.1.0 MVP: a generic, multi-company product. First company: ADWIA Pharmaceuticals QA Department.
**Replaces:** spreadsheets such as ADWIA's `R.M Evalution from 1 to 500.xlsx` (BRD §1).

## What it does
0. Hosts many company workspaces; each has its own data, users, branding (logo, colour), evaluation template and form codes. New companies start from a template library and can import their spreadsheet.
1. Keeps the register of received raw-material consignments (lots) with QC number, material, batches, dates, supplier, manufacturer and QC decision.
2. Scores each consignment on the company's template (ADWIA: Delivery 25, Price 10, Quantity 15, Quality 50 = 100) and prints the company's Consignment Evaluation Sheet (ADWIA: **FQA-P-050/03**).
3. Grades each supplier/broker (per RM code or overall) by average score into the template's bands (ADWIA: Accepted ≥80, Conditionally Accepted 60 to <80, Rejected <60) and prints the Supplier Performance Evaluation Sheet (ADWIA: **FQA-P-050/04**); evaluations are saved, submitted and approved.
4. Dashboard and reports (rejects and holds, expiry, supplier ranking, incomplete evaluations) with CSV export.

## Users
Platform admin (all companies); per company: QA Manager, QA Officer, Viewer. See [permissions](permissions.md).

## Scope
MVP: one React project; data in JSON files on disk (`qa-system-fe/data/companies/<id>/*.json`) via a Vite plugin; export/import per company. Out of scope: production backend, database, ERP integration, e-signatures (BRD §4.2).

## Seed facts
ADWIA: 500 consignments (490 Conform, 9 Reject, 1 Hold), 364 SAP suppliers, 192 materials, 17 repeated-lot groups. Only the Quality criterion is filled in the workbook (BRD P-2, Q1).
Nova Labs (demo): synthetic second company with a different template, to prove genericity.
