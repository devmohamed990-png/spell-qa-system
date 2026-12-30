# Business Rules (testable)

Each rule has an id QA-n and traces to the BRD (`Claude Documents/BRD.md` v0.2: BR-xxx, R-n, or open question Q#).
Status: **Baseline** = stated in the workbook/BRD; **Default** = proposed default used in the MVP until the business decides.

Tests cite these ids (`it('QA-11 / R-7: ...')`). Do not add rules without a BRD source; raise an open question instead.
**Generic product:** rules are expressed against the company's template and settings. ADWIA values are given as the example and the seed.

## Consignments
| Id | Rule | Source | Status |
|---|---|---|---|
| QA-1 | The QC number follows the company pattern (ADWIA `R {n}/{yy}`) and is unique within the company (`QC_NO_TAKEN`). A new consignment proposes the next free number for the current year | R-1 | Baseline |
| QA-2 | Mfg. and Exp. dates are required for a new consignment and Exp. is after Mfg. (`INVALID_DATES`). Seed lots with unknown dates are allowed | R-2 | Baseline |
| QA-3 | A template decision may link to one criterion option; choosing the decision sets and locks that criterion. ADWIA: Conform → Quality PASS (50), Reject → FAIL (0), Hold → not scored | R-3 | Baseline |
| QA-4 | ADWIA template `PHARMA_RM_STANDARD_100`: Delivery (25) on time 25 · delay 1 week 20 · up to 1 month 15 · 1 to 2 months 10 · more than 2 months 0; Price (10) lower 10 · comparable 5 · higher 0; Quantity (15) good 15 · moderate 10 · poor 5; Quality (50) pass 50 · fail 0 | R-4 | Baseline |
| QA-5 | Points = sum of scored options; max = sum of criterion weights; percent = points ÷ max × 100. Complete = every criterion scored | R-5 | Baseline |
| QA-6 | ERP batch number is text (leading zeros kept); `0` or empty means unknown | §7.1 | Baseline |
| QA-7 | Material type from the company's RM code prefixes (ADWIA 11 API, 12 Excipient, else Other) | Q4 | Default |
| QA-8 | Consignments in a repeated-lot group link to the other lots of the group | BR-015 | Baseline |
| QA-9 | Exp. within the company's warning window (ADWIA 180 days) → "Expiring"; past → "Expired" | R-11 | Default |

## Supplier performance
| Id | Rule | Source | Status |
|---|---|---|---|
| QA-10 | Average = mean of consignment percents for the chosen supplier/broker, optional RM code and period (Mfg. date, or received date when present) | R-6, Q5, Q6 | Baseline / Default |
| QA-11 | Band = first template band whose `minPercent` ≤ average (inclusive). ADWIA: ≥ 80 Accepted; ≥ 60 Conditionally Accepted; else Rejected. No batches → no band | R-7, Q2 | Default (inclusive bound) |
| QA-12 | Lots with an unscored decision (ADWIA Hold) count with 0 by default; the evaluator can exclude them | R-8, Q3 | Default |
| QA-13 | The sheet shows the incomplete count and a "decision-linked only" value (linked criterion points ÷ its weight × 100) as information; the band uses the real average | Q1 | Default |
| QA-14 | A saved evaluation is a snapshot (lines, sum, batches, average, band, template version) and does not change when consignments or templates change | R-9 | Baseline |
| QA-15 | Draft → Submitted → Approved or Returned; Returned → Submitted again. Only QA_MANAGER approves or returns; a return needs a comment; Approved is read-only | R-9 | Default |
| QA-16 | Editing a consignment that is in an approved evaluation warns that the approved snapshot stays unchanged | R-10 | Default |

## Suppliers
| Id | Rule | Source | Status |
|---|---|---|---|
| QA-17 | Supplier name is unique within the company (case- and space-insensitive). Register names not in the ERP master are flagged "Not in ERP master" | D-7 | Default |
| QA-18 | A supplier with consignments cannot be deleted, only deactivated; inactive suppliers cannot be chosen for new consignments | BR-008 | Default |

## Companies and templates
| Id | Rule | Source | Status |
|---|---|---|---|
| QA-21 | Company isolation: a user sees and opens only companies they are a member of (platform admin: all). No data crosses companies | R-13 | Baseline |
| QA-22 | Editing a template that has scored consignments creates a new version; existing consignments keep their version and points | R-14 | Baseline |
| QA-27 | A template is valid when: at least one criterion; every weight > 0; every option 0 ≤ points ≤ weight; at least one option equal to the weight; unique keys; at least one decision; bands sorted with distinct `minPercent` and one band at 0 | BR-020 | Default |
| QA-28 | Company id is a slug `^[a-z0-9-]{2,40}$`, unique; it names the company's data folder | BR-019 | Default |
| QA-29 | The brand colour is used only if its contrast with white is ≥ 4.5:1; otherwise the default teal is used and the settings page says why | NFR-7, NFR-2 | Default |

## Data and access
| Id | Rule | Source | Status |
|---|---|---|---|
| QA-19 | Import replaces a company's data only after the whole bundle passes schema validation and the user confirms; reset reloads that company's seed (only companies with a seed) | BR-016 | Baseline |
| QA-20 | The UI shows only what the user's role in the current company allows; a forbidden URL shows the Forbidden state | BR-001 | Baseline |
| QA-23 | Every change is written to the company's JSON files before the UI reports success; writes are atomic; a stale revision returns 409 `STALE_REVISION` and the UI refetches | BR-022, NFR-6, D-15 | Baseline |
| QA-24 | Spreadsheet import: every row is validated with the same rules as the form; invalid rows are listed with reasons and not imported | BR-021 | Default |

## Sign-in, users and passwords (BRD v0.3, `Claude Documents/AUTH_DESIGN.md`)
| Id | Rule | Source | Status |
|---|---|---|---|
| QA-30 | Username (case-insensitive) + password; any wrong combination gives the same `INVALID_CREDENTIALS` | BR-023, R-16 | Baseline |
| QA-31 | 5 failed attempts in a row → locked 15 min (`ACCOUNT_LOCKED`); inactive users cannot sign in (`ACCOUNT_DISABLED`); users without a password cannot sign in | R-16 | Default |
| QA-32 | Password: 8..128 chars, upper, lower, digit, special; not the username (`WEAK_PASSWORD`) | R-15 | Default |
| QA-33 | While `mustChangePassword`, only me / change-password / logout are allowed (403 `PASSWORD_CHANGE_REQUIRED`); UI shows only Change password | BR-026, R-18 | Baseline |
| QA-34 | Change password needs the current password (`WRONG_PASSWORD`), policy, confirmation, new ≠ current (`SAME_PASSWORD`); success clears the flag and ends the user's other sessions | BR-026, BR-027 | Baseline |
| QA-35 | Admin creates users with a unique username `^[a-z0-9._-]{3,40}$` (`USERNAME_TAKEN`), a temporary password and memberships; new users must change the password | BR-024 | Baseline |
| QA-36 | Admin sets a password → `mustChangePassword` and all the user's sessions end | BR-025, BR-026 | Baseline |
| QA-37 | Last active platform admin cannot be disabled or lose the flag (`LAST_ADMIN`); users are never deleted | R-19 | Default |
| QA-38 | QA_MANAGER changes roles only in their own company and cannot remove its last QA_MANAGER (`LAST_MANAGER`); only platform admins create users and set passwords | R-20 | Default |
| QA-39 | Remember me: checked = signed in for 30 days across browser and server restarts; unchecked = until the browser closes or 8 h idle; session ids stored only hashed; all revocations also end remembered sessions | BR-028 | Default |

## License (BRD v0.4, `Claude Documents/LICENSE_DESIGN.md`)
| Id | Rule | Source | Status |
|---|---|---|---|
| QA-40 | Valid key = Ed25519 signature verifies with the compiled-in Spell public key, payload `d` = this installation ID, today ≤ expiry; else `LICENSE_INVALID` / `LICENSE_OTHER_INSTALLATION` / `LICENSE_EXPIRED` | R-21..R-23 | Baseline |
| QA-41 | Status MISSING / INVALID / OTHER_INSTALLATION / EXPIRED, or licensed with licensee, issued, expires and days left | BR-030 | Baseline |
| QA-42 | Unlicensed: every API except the license endpoints → 403 `LICENSE_REQUIRED`; UI shows only activation | R-24 | Baseline |
| QA-43 | Anyone may activate while unlicensed; replacing a valid license needs a platform admin | BR-030 | Baseline |
| QA-44 | Expiry banner for platform admins from 30 days before expiry | BR-031 | Default |

