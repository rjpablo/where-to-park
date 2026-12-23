# Plan: "Actually closed" reports and a "Last check-in" indicator (PAD-15)

**Status: plan only (11 Dec 2026).** No code, migration or deploy has been done for this. Code read: `cursor/where-to-park-android-50c5` at `412ad46`, which already contains all of `feature/rj-desktop` (there was nothing new to pull in).

rj asked (t264u):

> Do we have an existing feature that allows drivers to mark a listing a "actually closed" for when a listing is marked as open but actually closed? I also would like a "Last admittance" or "last check-in" indicator on the listing details page. Check if those exist and create a plan if they don't.

---

## 1. What exists today

### 1a. Reporting a listing as "actually closed": **no dedicated feature; a generic one partly covers it**

| Piece | Where | What it does |
|---|---|---|
| **Report listing** button on Listing details | `app/location/[id].tsx` (button ~line 662–676, form ~684–695, submit ~221–233) | Shows **only when signed in**. Opens an inline form with **one free-text reason box, prefilled with "Inaccurate rates"**. On success it shows the top toast **'Report sent'** and closes the form. |
| `submit_report(p_target_type, p_target_id, p_reason, p_details)` | `supabase/migrations/20241029000016_reports.sql` | SECURITY DEFINER. Refuses signed-out callers (`not_authenticated`) and an empty reason. Accepts target `location` or `review` only. **No duplicate check, no rate limit.** |
| `reports` table | `supabase/migrations/20241029000001_initial_schema.sql` | `target_type`, `target_id`, `reporter_id`, `reason` (**free text, no list of reasons**), `details`, `status` (`pending`/`resolved`/`dismissed`), `resolved_by`, `resolved_at`, `created_at`. RLS: anyone signed in can insert their own row; **only admins can read** (`20241029000002_rls_policies.sql`). |
| Admin **Moderation** queue | `app/admin/reports.tsx` | Lists pending reports: target kind ("Listing"/"Review"), the reason text, details, time. Actions **Resolve**, **Hide** (for a listing: `published = false`, so it disappears from search and details), **Dismiss** via `resolve_report` (admin only). **It doesn't show the listing's name** and doesn't group several reports about the same listing. |
| Owner/manager notification | `notify_listing_report()` trigger `reports_notify`, `supabase/migrations/20241029000074_push_events.sql` (lines ~190–214) | On a new listing report, notifies the listing's **owners and managers** (not staff): "Your listing was reported", body `<listing>: "<reason>"`. The reporter isn't named. Tapping it opens the listing hub. Push setting `report` in `20241029000073_push_settings.sql`. **Admins are not notified**; they only see the Moderation pill. |
| Spec (planned, not built) | `docs/spec.md` line 285 | "Drivers report listing as 'actually full', 'closed', 'doesn't exist', 'unsafe', 'wrong info'; several reports in short window flag it and notify Operator". No 🟩, so it was never built as preset reasons or auto-flagging. |

**Conclusion:** a driver can report a closed listing today only by overwriting "Inaccurate rates" with their own words. There is no "Actually closed" choice, no limit on repeats, no grouping or flagging, and no admin notification.

### 1b. "Last admittance" / "Last check-in" on Listing details: **doesn't exist**

| Piece | Where | Notes |
|---|---|---|
| Availability badge with a relative time | `src/components/AvailabilityBadge.tsx`, used on Listing details `app/location/[id].tsx` ~line 573 and in search | Shows the spots/Full badge plus `formatRelativeTime(locations.availability_updated_at)` ("just now", "5min ago", "3h ago", "2d ago"). |
| `locations.availability_updated_at` | `0001`, updated by many paths: session sync (`0064`, `0067`), Full switch (`0066`), manual counts (`0019`), area changes and deletes (`0067`, `0097`), reservations (`0049`) | This is **"availability last changed"**, not "last check-in". Turning the Full switch on or editing an area's counts changes it without anyone checking in. |
| Check-in time | `parking_sessions.started_at` (default now; staff can set a different Start) | The real check-in time. Driver reservation requests are **also rows in `parking_sessions`** (`0084`), with a future `started_at` and `approval_status` `pending`/`approved`/`rejected`; cancelling or rejecting sets `cancelled_at`. |
| Check-in log | `availability_events` (`change = 'walk_in_started'`, actor = the staff member) | Written by `start_walk_in`. It records **who** checked in (staff), so it must not be exposed to drivers. |
| Who can read sessions | `20241029000002_rls_policies.sql` lines ~221–232 | Only the driver of their own session and the listing's operator/staff. **Other drivers and guests can't read sessions**, so a public "last check-in" needs a SECURITY DEFINER function that returns only a timestamp. |
| Opening hours / last-entry time | `locations.hours TEXT` (`0001`) | **Unused.** No screen edits or shows it, and there's no structured opening-hours or last-admittance model anywhere. |
| Listing details data | `app/location/[id].tsx` ~line 272 (`locations` select `*` plus areas, photos, rates, reviews); live refresh ~line 240 via `useAvailabilityChanges` (broadcast on `locations` changes, `0068`) | |

---

## 2. Plan A: "Actually closed" reports

### UX
- Keep the existing **Report listing** button (signed-in only), in the same place.
- The form becomes a set of **preset reason chips** (single choice), from the spec list:
  **Actually closed** · **Actually full** · **Doesn't exist** · **Unsafe** · **Wrong info** · **Other**
  - **Other** shows the free-text box (required for Other).
  - Optional **Details** box for the presets (stored in `reports.details`, which exists already).
  - No default preselected, so nobody sends "Inaccurate rates" by accident.
- Submit → top toast **'Report sent. Thanks for letting us know.'** (the shared translucent toast), form closes.
- A repeat from the same person for the same listing inside the window → toast **'You already reported this listing recently.'** (info toast), no new row.
- Guest taps: the button stays hidden, as today (decision 4).
- **Admin › Moderation** (`app/admin/reports.tsx`):
  - Each card shows the **listing name** (a link to the listing) and the **preset reason** as a label, plus the free text.
  - Reports are **grouped per listing**: "3 reports in the last 24 h (2 'Actually closed')" with the individual reports under it.
  - A **flagged** marker when the auto-flag rule is met (decision 2).
  - Actions unchanged: Resolve / Hide (unpublish) / Dismiss. When several reports share a listing, resolving one can resolve the group (decision 2).

### Data model and migration (next number 0107)
- `reports.reason_code TEXT NULL` with `CHECK (reason_code IN ('closed','full','doesnt_exist','unsafe','wrong_info','other'))`. Old rows stay NULL and show their free-text `reason`.
- `reports.flagged_at TIMESTAMPTZ NULL` on the listing (or a small `listing_report_flags(location_id, reason_code, flagged_at, cleared_at)` table) if auto-flag is chosen.
- Index `reports (target_type, target_id, created_at DESC)` and `(reporter_id, created_at DESC)` for the limits.
- Thresholds in `platform_settings` (key/value): e.g. `report_flag_count = 3`, `report_flag_window_hours = 24`, `report_user_daily_limit = 10`.

### RPCs and RLS
- `submit_report` gets `p_reason_code TEXT DEFAULT NULL`. When given, the server stores a fixed English label in `reason` ("Actually closed") so old admin screens still read well. Old app builds that send only free text keep working (the new build is needed for chips).
- Limits enforced **on the server**:
  - Signed in (already).
  - **One report per user per listing per 24 h** (any reason) → returns `already_reported`.
  - **Per user per day cap** (e.g. 10 across all listings) → `rate_limited`.
  - The listing's own owners, managers and staff can't report their own listing → `own_listing` (suggest; decision 4).
- Admin queue reads through a new admin-only SECURITY DEFINER `admin_pending_reports()` that returns listing name, reason code, and counts per listing in the window (the current direct `reports` select works for admins but has no listing name).
- RLS unchanged: only admins read reports. Owners see the notification, not the queue.

### Abuse
- Signed-in only, one per user per listing per day, daily cap per user.
- Optional: require a verified email, the same rule rj added for creating a listing (`listing_email_verified`, `0102`). Decision 4.
- Auto-flag counts **distinct reporters**, so one person can't flag a listing alone.

### Notifications
- Owners and managers: already notified per report ("Your listing was reported: 'Actually closed'"). Keep it; optionally include the count: "3 drivers reported your listing as closed in the last 24 h".
- Staff: not today (decision 3).
- Admins: **not notified today**. Suggest a notification row (and push) to admins when a listing becomes flagged, opening Moderation.

### Auto-flag (decision 2)
- **Option A: no auto-flag.** Admin and owner judge from the grouped queue. Smallest.
- **Option B: flag only (recommended).** When N distinct drivers report the same listing with the same reason inside the window (suggest 3 in 24 h), mark it flagged, notify admins and the owner/managers. Nothing changes for drivers. Admin decides to Hide (unpublish) or Dismiss.
- **Option C: show drivers a warning.** As B, plus a small note on Listing details for everyone, e.g. "3 drivers reported this listing as closed today". Risky: false reports can scare drivers off a working lot, and it needs a rule to clear (owner confirms open, admin dismisses, or it expires after X hours).

### Edge cases
- Listing already unpublished or deleted: refuse the report (`not_found`), as today for missing listings.
- Marked FULL vs closed: a listing marked Full is still "open". The chip list keeps **Actually full** and **Actually closed** separate.
- Old app versions: they send free text only; `reason_code` stays NULL.
- Report on a review: the review report link uses the same form; keep review reports free text (chips only for listings).

### Test cases
1. Signed-in driver opens Report listing → sees chips, none preselected → picks **Actually closed** → **Send report** → top toast, form closes; one `reports` row with `reason_code = 'closed'`.
2. Same driver reports the same listing again within 24 h → "You already reported this listing recently.", no new row.
3. Same driver reports a **different** listing → allowed (until the daily cap).
4. Guest: no Report listing button.
5. Owner/manager of the listing reports it → refused `own_listing` (if decision 4 says so).
6. Owner and managers get "Your listing was reported: 'Actually closed'"; the reporter isn't named; staff don't.
7. Admin Moderation shows the listing name, the reason label, and "n reports in 24 h"; grouping works; Resolve/Hide/Dismiss still work; Hide unpublishes.
8. Auto-flag (if B/C): 3 distinct drivers, "Actually closed", within 24 h → flagged, admins notified; 3 reports from 1 driver → not flagged.
9. Old free-text reports still display.
10. SQL tests in `supabase/tests/` for limits, flags and RLS; unit tests for chip → label mapping.

### Rough size
- Chips + `reason_code` + per-user limits + admin listing name/grouping: **medium** (1 migration, listing page form, admin queue, SQL and unit tests).
- Auto-flag + admin notification: **small–medium** extra.

---

## 3. Plan B: "Last check-in" / "Last admittance" indicator

### What it could mean (decision 5)
1. **Real last check-in**: the latest time a vehicle was checked in at this listing by staff (from `parking_sessions`). Tells drivers "someone parked here recently, so it's operating".
2. **Owner-set last admittance**: a time the owner enters, e.g. "Last entry 10:00 PM". This is a cutoff rule, not an event. Needs an opening-hours-style setting (none exists).
3. **Both**: show the real last check-in, and the owner's cutoff when set.

### UX (real last check-in)
- **Listing details**, directly under the availability badge (under the spots/Full badge and its "updated" time):
  - Today: **"Last check-in: 12 min ago"**
  - Yesterday: **"Last check-in: yesterday 9:40 PM"**
  - Older: **"Last check-in: Mon, Dec 8, 9:40 PM"**
  - Never: **"No check-ins yet"** (or hide the line; decision 7).
- Absolute clock time is more useful than "3h ago" for judging whether a lot is open now, so the wording above uses clock times after today. All times in Asia/Manila.
- Visible to **everyone**, including guests (decision 6).
- Refreshes with the existing live availability refresh (`useAvailabilityChanges`), since a check-in also updates `locations.availability_updated_at` through the session sync trigger.
- Optional: also show on search result cards. Not proposed by default (clutters cards).

### Data: how to compute "last check-in"
A session counts as a check-in when:
- `started_at <= now()` (skip future-start reservations and future-start walk-ins),
- `cancelled_at IS NULL` (skip cancelled or rejected reservations),
- `approval_status IS DISTINCT FROM 'pending'` (skip unapproved requests).

Two ways:
- **On read (recommended):** a SECURITY DEFINER `listing_last_check_in(p_location_id uuid) RETURNS timestamptz` that returns `max(started_at)` over the sessions that count. Always correct, including when staff edit a Start time backwards or cancel a session. Add index `parking_sessions (location_id, started_at DESC)`.
- **Stored column:** `locations.last_check_in_at` kept by a trigger. Free with the existing `locations` select and the live broadcast, but needs careful maintenance for edits and cancellations, and "future start becomes past" needs no update (time just passes), so it's fine, but edits are the risk.

Note: an approved reservation becomes "started" at its start time even if the driver never arrives (there is no separate arrival confirmation). Decision 5 includes whether reservations count.

### Owner-set last admittance (if chosen)
- New `locations.last_admittance_time TIME NULL` (one time for every day), or per-weekday times later. Owners/managers set it on Edit listing ("Last admittance (optional)", time picker).
- Listing details shows **"Last admittance: 10:00 PM"** when set. After that time today, it could read "Last admittance was 10:00 PM" (wording to confirm).
- Separate from the unused `locations.hours` text.

### Privacy
- Return **only a timestamp** (or null). No plate, vehicle, area, session id, staff member or driver.
- No direct read on `parking_sessions` or `availability_events` for drivers/anon. The function is SECURITY DEFINER with a fixed `search_path`, granted to `anon, authenticated`, and only for published, not-deleted listings.
- Relative/absolute time is coarse enough not to identify anyone; optionally round to 5 minutes (not proposed).

### Owners and staff
- They see the same line on the public listing page. No notification needed.
- If the owner-set cutoff is chosen, it's edited on Edit listing by owners/managers.

### Edge cases
- Future-dated walk-in (reservation by staff): doesn't count until its start.
- Edited Start moved into the past/future: on-read compute follows it.
- Cancelled session that was the latest: falls back to the previous one.
- Listing with no monitored areas ("Available" instead of a count): still shows last check-in.
- Deleted/unpublished listing: function returns null.
- Time zones: display in Asia/Manila like other listing times.

### Test cases
1. Walk-in checked in 10 minutes ago → "Last check-in: 10 min ago".
2. Last check-in yesterday → "Last check-in: yesterday 9:40 PM".
3. Only future reservations → "No check-ins yet".
4. Pending/rejected/cancelled reservation → ignored.
5. Staff edits the latest session's Start to an earlier time → line updates to the next latest.
6. Guest (signed out) and a driver who never parked there both see the line; neither can read `parking_sessions` directly.
7. Response contains only the timestamp (no plate).
8. Live: a staff check-in while a driver has the page open → line updates without reload.
9. Owner-set cutoff (if chosen): set 10:00 PM on Edit listing → "Last admittance: 10:00 PM" on details; clear it → line gone.

### Rough size
- Real last check-in (RPC + index + line on details + live refresh + tests): **small–medium**.
- Owner-set cutoff (column + Edit listing field + line + tests): **small–medium**.

---

## 4. Decisions for rj

1. **Closed reports: how to offer it?** (a) Add preset reason chips, including **Actually closed**, to the existing **Report listing** form (recommended), or (b) a separate one-tap **"Report as closed"** button next to the availability badge.
2. **Auto-flag after several closed reports?** (A) No, admin/owner review only; (B) flag it for admins and notify admins and the owner after **N distinct drivers in a time window** (suggest 3 in 24 h), nothing shown to drivers (recommended); (C) as B plus a public "Drivers reported this listing as closed" note on Listing details.
3. **Who gets notified about closed reports?** Owners and managers already are. Add **admins** (on flag) and/or the listing's **staff**?
4. **Who may report, and limits?** Signed-in only (today). One report per user per listing per 24 h and a daily cap (suggest 10). Should the listing's own team be blocked from reporting it? Should a verified email be required, like creating a listing?
5. **"Last check-in" meaning:** (a) the real last staff check-in time, (b) an owner-set last-admittance cutoff, or (c) both. And do **approved reservations** that reach their start time count as check-ins, or only staff walk-in check-ins?
6. **Who sees the last check-in line?** Everyone including guests (recommended), or signed-in only.
7. **Wording and empty state:** "Last check-in: …" vs "Last admittance: …"; clock time vs "x ago"; show "No check-ins yet" or hide the line when there are none.
