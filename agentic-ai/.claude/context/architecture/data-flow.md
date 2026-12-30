# Data Flow (MVP, as built 2026-12-30)

```
Workbook .xlsx ──(scripts/import-workbook.py, once)──> data/seed/adwia/*.json, data/seed/platform.json (committed)
Synthetic generator ─────────────────────────────────> data/seed/nova-labs/*.json, data/seed/credentials.json (admin hash only)
                                                            │ first start / migration / reset
                                                            ▼
Browser ─/api/auth/login (username, password, remember)─> server/auth.ts ── scrypt verify ── data/credentials.json
   │        Set-Cookie qa_session (HttpOnly, SameSite=Strict; Max-Age 30 d only with Remember me)
   │                                                       remembered sessions ─> data/sessions.json (SHA-256 ids only)
   ▼
UI ─hooks (TanStack Query)─> repositories ─fetch /api/data/*─> access checks (session, membership, role) ─> json-file-store ─atomic write─> data/companies/<id>/*.json, data/platform.json
 ▲
 └── invalidate ['company', id, ...] on success; 409 STALE_REVISION → refetch + toast; 401 → login; 403 PASSWORD_CHANGE_REQUIRED → change password
Spreadsheet (XLSX/CSV) ─read-excel-file in the browser─> column mapping ─> validated rows ─> same repositories
Filtered rows ─exportXlsx (write-excel-file, lazy)─> <company>-<page>-yyyymmdd.xlsx download
Settings → Data: export bundle / import bundle / reset to seed
```

- Each data file: `{ "revision": n, "updatedAt": "...", "items": [...] }`; PUT sends the revision it read (D-15).
- Writes: validate with the shared zod schema → write `<file>.tmp` → rename. One queue per file.
- Password changes, admin password resets and deactivation revoke sessions (also remembered ones). Changing server code restarts Vite: non-remembered sessions end.
- Forgotten admin password: stop the server, delete the admin entry from `data/credentials.json`, restart (re-seeded from `data/seed/credentials.json`).
- Business data lives only in the JSON files; the browser keeps it only in the Query cache. `localStorage` holds UI preferences only: `qa.theme`, language, sidebar, `qa.density.*`, `qa.lastUsername` (only after Remember me).
- No outbound network calls except Google Fonts.
