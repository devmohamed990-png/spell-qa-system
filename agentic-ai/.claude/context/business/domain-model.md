# Domain Model

```
Platform
 ├─ AppUser ──< Membership (companyId, role) >── Company
 └─ Company (branding, settings, forms, QC pattern, material prefixes)
     ├─< EvaluationTemplate (versioned: criteria ─< options, decisions, bands)
     ├─< Supplier 1 ──< Consignment >── (Material: rmCode + rmName, derived)
     │                      └── RepeatGroup (0..1)
     └─< PerformanceEvaluation ──< EvaluationLine (snapshot of a Consignment)
```

| Entity | Key fields | Notes |
|---|---|---|
| Company | id (slug), name, shortName, department, logo, primaryColor, qcNoPattern, materialTypes, forms{consignment, performance}, expiryWarningDays, templates, activeTemplateVersion, active | One folder `data/companies/<id>/` (QA-28) |
| EvaluationTemplate | version, name, criteria{key, label, weight, options{key, label, points}}, decisions{key, label, tone, linkedCriterion, linkedOption}, bands{key, label, minPercent, tone} | QA-3, QA-11, QA-22, QA-27 |
| Consignment | serial, qcNo, rmCode, rmName, supplierBatchNo, sapBatchNo, mfgDate, expDate, receivedDate, supplierId, manufacturerName, manufacturerCountry, decision, templateVersion, scores{criterionKey → optionKey}, remarks, repeatGroupId | Points, percent and completeness are computed (QA-5) |
| Supplier | erpCode, name, street, city, country, inErpMaster, active | QA-17, QA-18 |
| Material | rmCode, rmName, type | Derived (QA-7) |
| RepeatGroup | id, serials[] | QA-8 |
| PerformanceEvaluation | number `PE-yyyy-nnnn`, supplierId, rmCode?, period, includeUnscored, templateVersion, lines[], sumPercent, batches, average, bandKey, status, preparedBy/At, reviewedBy/At, reviewComment | QA-14, QA-15 |
| AppUser | name, title, platformAdmin, memberships[] | Demo users (D-4) |

Files: `data/platform.json` (companies index, users); `data/companies/<id>/{company,consignments,suppliers,evaluations,repeat-groups}.json`. Full types: `Claude Documents/TECHNICAL.md` §4.
