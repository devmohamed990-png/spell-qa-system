# Spell QA: Sign-in, Users and Passwords (design)

| Item | Value |
|---|---|
| Date | 2026-12-30 |
| Planned by | Claude Opus 5.5 |
| Implemented by | Claude Sonnet 5.5 agents F (server + data) and G (UI) in parallel |
| User request | "Login page; the admin user has the an owner-chosen password, can add users, assign roles and change users' passwords. On first login, and after every admin password change, the user must reset the password himself." |
| BRD | v0.3: BR-023..BR-027, R-15..R-20, Q11 |

## 1. Decisions
| Id | Decision |
|---|---|
| D-16 | Real sign-in with username + password replaces the demo user picker |
| D-17 | Authentication runs in the JSON file-store Vite plugin (server side, Node `crypto.scrypt`); the browser never sees password hashes |
| D-18 | Session = random 32-byte id in an **HttpOnly, SameSite=Strict, Path=/** cookie `qa_session`; sessions kept in memory in the plugin (restart = sign in again); idle timeout 8 h. No tokens or passwords in browser storage |
| D-19 | Credentials in a separate git-ignored file `data/credentials.json`; `platform.json` keeps profile + memberships only and never contains hashes |
| D-20 | Bootstrap admin: username `admin`, an owner-chosen password (user request), stored in `data/seed/credentials.json` as an scrypt hash only. Not forced to change on first sign-in (the owner chose it); see Q11 |
| D-21 | Users created by the admin, and users whose password the admin sets, get `mustChangePassword = true` and must set their own password before any other action |
| D-22 | User management (create user, roles, set password, activate/deactivate) is in **Platform → Users** for PLATFORM_ADMIN. A company's QA_MANAGER can change roles of members **of that company only** (Settings → Users); password setting is admin only |
| D-24b | **Remember me** (user request): unchecked → browser-session cookie (no Max-Age), idle timeout 8 h; checked → persistent cookie `Max-Age` 30 days, session expires 30 days after sign-in (absolute). Sessions are persisted in git-ignored `data/sessions.json` storing only the SHA-256 of the session id, so remembered sign-ins survive a restart. Password change, admin password set, deactivation and sign-out revoke them. The last username is pre-filled only when Remember me was used (UI preference) |
| D-23 | The API now enforces access: every `/api/data/*` call needs a session; company routes need membership (or platform admin); writes need a role with a write permission (not VIEWER); platform PUT and company creation need platform admin |

## 2. Rules (testable, see business-rules.md QA-30..QA-38)
| Id | Rule |
|---|---|
| QA-30 | Sign-in with username (case-insensitive) + password. Wrong username or password → the same message `INVALID_CREDENTIALS` (no hint which one is wrong) |
| QA-31 | 5 failed attempts in a row lock the account for 15 minutes (`ACCOUNT_LOCKED`, with minutes left). A successful sign-in resets the counter. Inactive users cannot sign in (`ACCOUNT_DISABLED`). Users with no password set cannot sign in (`INVALID_CREDENTIALS`) |
| QA-32 | Password policy: 8 to 128 characters, at least one upper-case letter, one lower-case letter, one digit and one special character; not equal to the username. Error `WEAK_PASSWORD` with the failed checks |
| QA-33 | While `mustChangePassword` is true, the session can only call `GET /api/auth/me`, `POST /api/auth/change-password` and `POST /api/auth/logout`; everything else → 403 `PASSWORD_CHANGE_REQUIRED`. The UI shows only the Change password screen |
| QA-34 | Change password needs the current password, a new password that meets QA-32, a confirmation that matches, and new ≠ current (`SAME_PASSWORD`). Success clears `mustChangePassword`, sets `passwordChangedAt`, keeps the current session and ends the user's other sessions |
| QA-35 | Admin create user: name, title, username (unique, `^[a-z0-9._-]{3,40}$`, `USERNAME_TAKEN`), temporary password (QA-32), memberships (company + role), platform admin flag. The user gets `mustChangePassword = true` |
| QA-36 | Admin set password: the admin types a temporary password (or generates one, shown once); the user gets `mustChangePassword = true` and all of that user's sessions end |
| QA-37 | The last active platform admin cannot be deactivated, lose the platform admin flag, or be deleted (`LAST_ADMIN`). Users are never deleted, only deactivated (deactivation ends their sessions) |
| QA-39 | Remember me: checked = signed in for 30 days across browser and server restarts; unchecked = until the browser closes or 8 h idle. Session ids are stored only hashed. Revocation rules of QA-34/QA-36/QA-37 also end remembered sessions; sign-out ends the current one |
| QA-38 | A QA_MANAGER may change roles or remove memberships only for their own company and cannot remove the company's last QA_MANAGER (`LAST_MANAGER`) |

## 3. Files
```
data/platform.json        { revision, updatedAt, companies[], users[] }      users: id, username, name, title, platformAdmin, active, memberships[]
data/credentials.json     { revision, updatedAt, items: [ { userId, passwordHash, salt, mustChangePassword, passwordChangedAt, failedAttempts, lockedUntil } ] }   (git-ignored)
data/seed/platform.json   admin user "System Administrator" (username admin, platformAdmin) + demo users with usernames
data/seed/credentials.json  admin only: scrypt hash of the owner-chosen password, mustChangePassword false
```
Hash: `scrypt(password, salt16, 64, { N: 16384, r: 8, p: 1 })`, hex; compare with `timingSafeEqual`.
Migration on start: if live `platform.json` users have no `username`/`active`, fill them from the seed by id (default `active: true`); if `credentials.json` is missing, copy it from the seed. Demo users (nadia.farouk, omar.hassan, mona.adel, karim.nabil) have **no password** until the admin sets one.

## 4. API (in `server/json-file-store.ts` or a new `server/auth.ts` used by it)
| Method | Path | Who | Body → result |
|---|---|---|---|
| POST | `/api/auth/login` | anyone | `{username, password}` → sets cookie; `{ user: PublicUser, mustChangePassword }` |
| POST | `/api/auth/logout` | session | clears cookie and session |
| GET | `/api/auth/me` | session | `{ user: PublicUser, mustChangePassword }` or 401 `UNAUTHENTICATED` |
| POST | `/api/auth/change-password` | session | `{currentPassword, newPassword}` → `{ ok: true }` |
| GET | `/api/admin/users` | platform admin, or QA_MANAGER (only users who are members of their companies) | `PublicUserWithStatus[]` (adds `hasPassword`, `mustChangePassword`, `lockedUntil`, `passwordChangedAt`) |
| POST | `/api/admin/users` | platform admin | `{name, title, username, password, platformAdmin, memberships}` → user |
| PUT | `/api/admin/users/:id` | platform admin | `{name, title, platformAdmin, active}` |
| PUT | `/api/admin/users/:id/memberships` | platform admin (all) or QA_MANAGER (own company entries only) | `{ memberships }` (QA_MANAGER: the full list, but only own-company entries may differ) |
| POST | `/api/admin/users/:id/password` | platform admin | `{ password }` → `{ ok: true }` (sets mustChangePassword, ends sessions) |
| POST | `/api/admin/users/:id/unlock` | platform admin | clears lock and counter |
`PublicUser = { id, username, name, title, platformAdmin, active, memberships }`. Errors are problem+json with `code`: `UNAUTHENTICATED` 401, `FORBIDDEN` 403, `PASSWORD_CHANGE_REQUIRED` 403, `INVALID_CREDENTIALS` 401, `ACCOUNT_LOCKED` 423, `ACCOUNT_DISABLED` 403, `WEAK_PASSWORD` 400, `SAME_PASSWORD` 400, `WRONG_PASSWORD` 400 (change-password current), `USERNAME_TAKEN` 409, `LAST_ADMIN` 422, `LAST_MANAGER` 422.
Existing `/api/data/*`: 401 without a session; `PUT /api/data/platform` and `POST /api/data/companies` platform admin only; `GET /api/data/platform` returns users **without** credential fields; company routes check membership; PUT/import/reset on a company need a non-VIEWER role (reset/import: QA_MANAGER or platform admin). Login requests are not logged with bodies.

## 5. Client contract (`@/data/hooks`, agent F)
```ts
useMe(): UseQueryResult<{ user: AppUser; mustChangePassword: boolean } | null>   // null on 401, key ['auth','me']
useLogin(): UseMutationResult<{ user: AppUser; mustChangePassword: boolean }, DomainError, { username: string; password: string }>
useLogout(): UseMutationResult<void, DomainError, void>          // clears the whole query cache
useChangePassword(): UseMutationResult<void, DomainError, { currentPassword: string; newPassword: string }>
useAdminUsers(): UseQueryResult<AdminUser[]>                      // AdminUser = AppUser & { hasPassword; mustChangePassword; lockedUntil: string|null; passwordChangedAt: string|null }
useCreateUser(), useUpdateUser(), useUpdateMemberships(), useSetUserPassword(), useUnlockUser()   // invalidate ['admin','users'] and ['platform']
```
`AppUser` gains `username: string` and `active: boolean`. `src/domain/password.ts` (agent F): `checkPassword(pw, username) → { ok, failed: ('length'|'upper'|'lower'|'digit'|'special'|'username')[] }`, `USERNAME_RE`, `generatePassword()` (meets policy, 14 chars). A global 401 from any request → `['auth','me']` set to null (redirect to /login); 403 `PASSWORD_CHANGE_REQUIRED` → refetch me.

## 6. UI (agent G)
- `/login`: split layout (brand panel + form). Username, password with show/hide toggle and Caps Lock hint, Sign in button with busy state, translated errors (locked: minutes left), MVP/GxP notice. No list of demo users, no password shown on the page.
- `/change-password`: required mode (after login with `mustChangePassword`: explains why, no navigation, Sign out only) and voluntary mode (user menu → Change password). Current, new, confirm; live policy checklist (QA-32); strength meter; success toast → continue.
- Guards: no session → `/login` (keep the intended URL and return to it); `mustChangePassword` → `/change-password` from every route.
- `/platform/users` (platform admin): table (name, username, platform admin, companies and roles, status: Active / Disabled / Locked / Must change password / No password, last password change), search and filters; New user dialog (QA-35, temporary password with Generate + copy, memberships editor); Edit (name, title, platform admin, active); Roles (memberships editor); Set password dialog (QA-36, Generate + copy, warning that the user must change it at next sign-in); Unlock. Sidebar/Platform shell gets a "Users" item.
- Company Settings → Users (QA_MANAGER): list of company members with role change and remove via `useUpdateMemberships` (QA-38); "Add member" picks an existing active user; creating users and passwords: link to Platform → Users for platform admins, otherwise a note "ask your administrator".
- User menu: shows username and role, "Change password", "Sign out".
- en + ar texts for everything.
