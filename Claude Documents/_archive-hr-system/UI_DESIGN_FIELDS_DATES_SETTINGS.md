# UI/UX: read-only fields, date picker, settings page (HR D-28, portal D-38)

**Date:** 2026-12-29. **Planned with:** Claude Opus 5.5. **Implemented by:** Sonnet 5.5.
**User requirements (BRD 3.1–3.3, 2026-12-29):**
- 3.1 Redesign disabled and read-only text fields (typography, background, borders, spacing, contrast); clear distinction editable vs read-only; same standards in both apps; read-only stays accessible.
- 3.2 Adopt a professional, modern, feature-rich date-picker library across both systems: consistent everywhere, date ranges where applicable, modern calendar with smooth interactions, clear validation/errors, consistent formatting and localization, keyboard navigation and accessibility.
- 3.3 Redesign Settings: vertical tabs, clear categories, better navigation/spacing/typography/hierarchy, responsive.

**Both apps must look and behave identically** (same class recipes, same tokens, same component APIs). Each app keeps its own copy of the components (no shared package), so implement the recipes below verbatim in each.

## UI-1 Field states (3.1)

Three distinct states for Input, Textarea, Select/SearchSelect, LocalizedTextInput, DatePicker, number inputs:

| State | Background | Border | Text | Cursor / focus | Extra |
|---|---|---|---|---|---|
| **Editable** | `--surface` (white / dark surface) | 1px `--border`; hover `--border-strong`; focus 2px ring `--primary` at 35 % + border `--primary` | `--foreground`, 14px/20px | text cursor; focusable | placeholder `--muted-foreground` |
| **Read-only** (value is shown, cannot be changed *here*) | `--surface-muted` (subtle tint) | 1px **dashed** `--border` | `--foreground` (full contrast, ≥ 4.5:1) | default cursor; **still focusable** (`readOnly`, not `disabled`), focus ring subtle (`--ring` 20 %) so keyboard and screen-reader users can reach and copy the value | small lock icon (lucide `Lock`, 14px, `--muted-foreground`) at the inline-end, `aria-readonly="true"`; optional hint text below ("Managed in HR System", etc.) |
| **Disabled** (not applicable right now) | `--surface-muted` at 60 % | 1px solid `--border` at 60 % | `--muted-foreground` (≥ 4.5:1 against its background — pick the token value so it passes) | `not-allowed`; not focusable | no lock icon; if a reason exists, show it as hint text below |

Labels: 13px/18px, weight 500, `--foreground`; a read-only field's label is not dimmed. Required marker `*` in `--danger`. Field spacing: label → control 6px, control → hint/error 4px, field → field 16px. Errors: border `--danger`, ring `--danger` 30 %, message 12.5px `--danger` with `AlertCircle` icon, `aria-invalid` + `aria-describedby`.

Add a `ReadOnlyField` display component (label + value as text in the read-only style, supports empty "—", copy-friendly) and use it wherever forms currently show non-editable values in disabled inputs (e.g. HR-managed employee fields in the portal, read-only request detail values, HR-originated request data, employee profile view mode in HR). **Do not use `disabled` for "read-only"**: audit all `disabled` inputs; values that are informational become `readOnly`/`ReadOnlyField`.

Dark mode: define the same tokens for dark; verify contrast in both themes.

## UI-2 Date picker (3.2)

- **Library:** `react-day-picker` **9.x** + `date-fns` **4.x** (react-day-picker 9 uses date-fns 4) — pin exact versions already published (≥ 2 weeks old) in `package.json`. Popover: the existing `@headlessui/react` `Popover` with `anchor` (no new popover lib).
- **Components (same API in both apps):** `DatePicker` (single date, value `string | null` ISO `YYYY-MM-DD`), `DateRangePicker` (value `{start, end} | null`), and `DateTimePicker` only if a field already captures time. Props: `value`, `onChange`, `min`, `max`, `disabledDates?` (predicate), `placeholder`, `invalid`, `readOnly`, `disabled`, `clearable`, `id`, `aria-*`, `presets?` (range: "This week", "This month", "Last 30 days", "This year").
- **Trigger:** looks like an editable input (UI-1), shows the formatted date (or "start – end"), calendar icon at inline-end, clear (×) button when clearable and has value. Users can also **type** a date in the input (parsed with the locale format and ISO; invalid → inline error "Enter a valid date (dd/MM/yyyy)"), Enter commits, Esc reverts.
- **Calendar:** month + year dropdown captions (`captionLayout="dropdown"`), today highlighted, selected/range styles from `--primary` tokens, range shows start/end caps and middle tint, hover preview of the range, outside days muted, `weekStartsOn` 6 (Saturday) for `ar`, 0 for `en` (configurable), two months side by side for ranges on ≥ 768px, one month on mobile; smooth open/close (150 ms fade/scale, disabled under `prefers-reduced-motion`).
- **Localization:** date-fns locales `ar` / `enUS` from the current i18n language; RTL via `dir`. **Display format everywhere:** `dd/MM/yyyy` (both languages, Latin digits — matches the apps' existing number formatting); month names localized in the calendar. Storage/API stays ISO. One shared `formatDate`/`parseDate` helper per app used by tables, details and pickers so formatting is consistent.
- **Validation:** `min`/`max`/`disabledDates` disable days and reject typed values with a specific message ("Date must be on or after 01/01/2027"); range: end ≥ start enforced; required errors come from the form (zod) and render with UI-1 error style.
- **Accessibility:** react-day-picker keyboard grid (arrows, PageUp/PageDown month, Shift+PageUp/Down year, Home/End week, Enter select, Esc close), focus returns to the trigger, `aria-label` on the dialog/grid with the field label, `aria-live` announcement of the selected value.
- **Adoption:** replace every existing date input/`DatePicker` usage in both apps (forms, filters, dialogs). Filters that take a from/to pair become one `DateRangePicker` (e.g. HR leave records from/to, reports periods, portal attendance report, audit date filters); the portal leave request form's `period` field (start/end) uses `DateRangePicker`. Keep the same URL/query param names.

## UI-3 Settings page (3.3)

- **Layout (user change 2026-12-29: "need the settings page to be horizontal not vertical"):** page header (title + one-line description); below it a **horizontal tab bar** (Headless UI `TabGroup`, horizontal) under the header, full content width, sticky below the app top bar while scrolling, with a 1px bottom border; content panel below it (max-width 1040px). When the tabs don't fit, the bar scrolls horizontally (scroll-fade edges, current tab scrolled into view, no wrapping); on < 640px a full-width `Select` "Section" dropdown replaces the bar.
- **Tabs:** icon (lucide, 16px) + label + optional status dot (e.g. red when an integration has failures); active tab: `--primary` text and a 2px `--primary` underline (bottom border), inactive: `--muted-foreground`, hover `--foreground` with subtle tinted background; 40px height, 16px horizontal padding, 4px gap; keyboard arrows left/right (mirrored in RTL); selected tab in the URL (`?tab=`), deep-linkable; unsaved-changes guard when switching with dirty forms.
- **Compact spacing (user change 2026-12-29: "the space between the main section and the table should be small"):** page header → tab bar 8px; tab bar → first content element (section title, card or table) **12px**; section title/description → its first card/table 8px; page header bottom margin removed (no extra spacer). Do not add `mt-6`/`space-y-6` style gaps at the top of a tab panel.
- **Content:** each tab = section title (18px/600) + description (13px muted) + one or more cards (`Card` with header title/description, body, footer with Save/Cancel aligned end, saved toast). Consistent 24px gaps; forms in a 2-column grid on wide screens, 1 column on narrow.
- **Categories:** group what exists today — do not invent settings. Suggested (adapt to what each app actually has; empty categories are omitted):
  - **HR System:** General (company/locale/working week/calendar), Organization defaults, Leave (leave years/types links, policies), Workflows (workflow migration card, link to Workflows designer), Integrations (Employee Portal connection, Integration health card, HR leave publish card, dead letters, outbox), Notifications, Security & access (users/roles links, session), License, System (about/version, backups if any).
  - **Employee Portal:** General, Attendance, Requests (request-type related settings that remain in the portal), Notifications & email, HR integration (connection status, integration health, reconciliation, dead letters), ERP integration, Security & access, Backup & restore, License, System.
- **Backup & restore (user change 2026-12-29):** "النسخ الاحتياطي والاستعادة" / "Backup & restore" is its **own tab button** in the Settings tab bar (icon `DatabaseBackup`), and its full content (the existing backup page: create backup, list, download, restore, schedule) renders in that tab's panel directly under the tab bar — not inside "System" and not as a separate page. The old standalone route/menu entry redirects to `/settings?tab=backup` (menu entry removed, deep links keep working). Same in both apps if the app has backup/restore; omit the tab otherwise.
- Every existing settings card/control keeps working and keeps its permission checks; tabs whose content the user cannot see are hidden.

## UI-4 Tests and verification
Component tests for field states (readOnly focusable + aria-readonly, disabled not focusable, error wiring), DatePicker/DateRangePicker (typing, invalid, min/max, range order, keyboard, ar/en formatting, RTL), Settings (vertical tabs, URL tab, responsive variants via matchMedia mock, permission-hidden tabs). Update all affected existing tests. `tsc -b`, `vitest`, `lint`, `build` pass.

### Implementation notes (portal)
- Versions: `react-day-picker` 9.14.0, `date-fns` 4.4.0 (exact). Components in `src/components/ui`: `fieldStyles.ts`, `Field.tsx` (`ReadOnlyField`, `readOnly` on Input/Textarea/Select/Checkbox), `DatePicker.tsx` (`DatePicker`, `DateRangePicker`, `presets`, `variant="filter"`), `SettingsLayout.tsx` (`SettingsLayout`, `SettingsCard`, `useSettingsDirty`); helper `src/lib/dates.ts`.
- Picker API: `value` ISO / `{start,end}`, `onChange(value | null)`; `label` names the dialog; Alt+ArrowDown opens, Enter commits typed text, Esc reverts. Tab bar sticky offset `top-[65px]` (portal top bar is 64px + border).
- Settings tabs (`?tab=`): general, requests, attendance, notifications, hr, backup, license; each form section saves by merging its fields over the latest settings object. Status dots: HR integration (failed postings / onboarding issues), backup (last backup failed).
- Deviations: no DateTimePicker; FilterBar date-time input type removed; disabled still used for non-applicable controls (preview, attachment rules when off).

### Implementation notes (HR)
- Versions: `react-day-picker` 9.14.0, `date-fns` 4.4.0 (exact; identical to the portal). Components in `src/components/ui`: `fieldStyles.ts`, `Field.tsx` (`ReadOnlyField`, `readOnly` on Input/Textarea/Select, `useFieldWiring`, `FormRow` context), `DatePicker.tsx` (`DatePicker`, `DateRangePicker`, props `compact`, `presets`, `allowOpenEnded`), `Card.tsx` (`CardFooter`). Date helpers in `src/lib/format.ts` (`formatDate`, `formatDateTime`, `parseDate`, `toIsoDate`, `fromIsoDate`, `dateFnsLocale`, `weekStartsOnFor`).
- Picker behaviour: typing commits on Enter/blur, an invalid or out-of-range entry shows the inline message and emits `null`; Esc reverts; ArrowDown opens the calendar; focus returns to the input after a pick. Read-only picker keeps the input focusable with a lock; filters use `compact` (pill, h-9).
- Settings tabs (`?tab=`): general, organization, leave, workflows, integrations (red dot on failed outbox items, dead letters or broker down), notifications, security, license. Leave and Security tabs are hidden without the matching permissions. Each card saves only its own fields on top of the latest settings; switching tabs with unsaved edits asks first.
- Deviations: no DateTimePicker (audit filters are date-only: from = start of day, to = end of day); HR has no backup/restore feature, so no Backup tab and no System tab; delegation period and leave period are one `DateRangePicker`; no holidays are passed as `disabledDates` because none are blocked today.
