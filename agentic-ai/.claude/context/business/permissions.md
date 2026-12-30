# Roles and Permissions

Source: BRD §5, BR-001, QA-20, QA-21. Fixed roles in the MVP (no role editor). Company roles apply only inside the company of the membership.

## Roles
| Role | Scope | Permissions |
|---|---|---|
| PLATFORM_ADMIN | Platform (flag on the user) | `platform.manage` + QA_MANAGER rights in every company |
| QA_MANAGER | Company | all company permissions |
| QA_OFFICER | Company | dashboard.view, consignment.view, consignment.manage, supplier.view, evaluation.view, evaluation.manage, report.view, settings.view |
| VIEWER | Company | dashboard.view, consignment.view, supplier.view, evaluation.view, report.view |

## Permission catalogue
| Permission | Covers |
|---|---|
| `platform.manage` | Company list, create company wizard, deactivate company; **Platform → Users**: create users, roles, platform-admin flag, set passwords, activate/deactivate, unlock (QA-35..QA-37) |
| `dashboard.view` | Dashboard |
| `consignment.view` / `consignment.manage` | Register, detail, materials, print consignment sheet / create, edit, score, spreadsheet import of consignments |
| `supplier.view` / `supplier.manage` | Supplier list and detail / add, edit, deactivate, spreadsheet import of suppliers |
| `evaluation.view` / `evaluation.manage` | Performance evaluations, print / create, edit draft, submit |
| `evaluation.approve` | Approve or return a submitted evaluation (QA-15) |
| `report.view` | Reports and CSV export |
| `settings.view` / `settings.manage` | See company settings / change general, branding, template, forms, roles of company members (QA-38, no passwords); export, import, reset data (QA-19) |

## Users (synthetic)
| User | Username | Platform admin | Memberships | Password |
|---|---|---|---|---|
| System Administrator | `admin` | yes | - | owner-chosen bootstrap password (D-20; not in the repository, D-38) |
| Nadia Farouk | `nadia.farouk` | no | adwia: QA_MANAGER | not set: the admin sets a temporary one |
| Omar Hassan | `omar.hassan` | no | adwia: QA_OFFICER | not set |
| Mona Adel | `mona.adel` | no | adwia: VIEWER | not set |
| Karim Nabil | `karim.nabil` | no | nova-labs: QA_MANAGER; adwia: VIEWER | not set |

Every `/api/data` call is checked server side: session required; company routes need membership (or platform admin); writes need a non-VIEWER role (D-23).
