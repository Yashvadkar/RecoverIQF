# RecoverIQ backend contract (frontend reference)
Status: backend complete through nudges. Not built yet: dashboard KPI data, sentiment, leaderboard, learning loop (see section 10).
Product idea: One case. One trail. Full visibility.

## 1. Stack and what already exists in the repo
Next.js 16.5 (App Router, TypeScript, src/), Tailwind v4, shadcn/ui (Radix, Nova), Supabase. Cache Components are OFF. Route protection is src/proxy.ts (not middleware.ts). Windows + PowerShell, edited in Antigravity.
Existing helpers (do not rewrite): src/lib/supabase/client.ts (browser), server.ts (server, user session), admin.ts (service role: NEVER import in UI code), src/lib/auth.ts (getProfile, requireRole(...roles), HOME_BY_ROLE), src/app/login/actions.ts (signIn, signOut), src/app/page.tsx (role router), src/types/database.ts (generated, in the repo).
Role homes: agent -> /agent, l2_manager and l1_manager -> /manager, executive -> /executive. Every role page starts with requireRole(...).

## 2. Roles, visibility, demo users
Agent sees only cases assigned to them. L2 manager: their branch. L1 manager: their region. Executive: everything.
Raw borrower contact data (table borrower_pii) and loan_accounts: Agent and L2 only, for cases in their scope. L1 and Executive only get masked data (masked_name, masked_phone, account_masked). audit_log: Executive only. weight_proposals: L1 and Executive.
Demo users (all @recoveriq.demo; password given privately):
- Executive: anita.kulkarni
- L1: vikram.joshi (Maharashtra), suresh.gowda (Karnataka), hiral.shah (Gujarat)
- L2: neha.patil (Pune), sanjay.bhosale (Nagpur), kavya.rao (Bengaluru), mahesh.hegde (Mysuru), jignesh.desai (Ahmedabad), mitesh.patel (Surat)
- Agents: Pune rahul.shinde, pooja.jadhav, amit.kale; Nagpur imran.sheikh, sachin.wankhede; Bengaluru arjun.naik, divya.shetty; Mysuru kiran.murthy, latha.bhat; Ahmedabad chirag.trivedi, nirali.vyas; Surat dhruv.parmar, komal.solanki
Data: 204 demo cases across Pune, Nagpur, Bengaluru, Mysuru, Ahmedabad, Surat. About 60 are on the field track and assigned to agents; the rest are on the digital track with no agent. Amounts are in rupees, dates in IST.

## 3. Rules the UI must respect
- A case is shown paid/closed only when status is 'paid'/'closed'. The UI never sets that; only the payment webhook does. While a payment is 'initiated' show "Waiting for payment confirmation".
- Never fabricate numbers, rankings or names. Empty data gets an honest empty state.
- Never show raw PII to L1/Executive. Never log or display message text of nudges (it is not stored).
- Never use the service-role client in UI code. All reads and writes use the signed-in user's session.
- Show database error messages as-is; they are written to be human readable (e.g. "Contact is not permitted between 19:00 and 08:00 (Asia/Kolkata)").
- Error codes: 42501 = not allowed, 23514 = a business rule refused it (message explains), 23505 = duplicate.

## 4. Reading data (select with the user's session; row-level security filters automatically)
View case_overview: id, account_masked, status, channel, risk_score (0-100), risk_band (low|medium|high), is_default, assigned_agent_id, branch_id, region_id, overdue_amount, missed_emis, overdue_since, contact_attempts, dpd, dpd_bucket ('0-30'|'31-60'|'61-90'|'90+'), masked_name, masked_phone, city, state, pincode, amount_recovered, amount_remaining, preferred_language ('en'|'hi'|'mr'|'kn'|'gu').
View case_worklist = case_overview + last_contact_at, open_promise_date, open_promise_amount, next_action ('resolve_dispute'|'follow_up_promise'|'first_contact'|'revisit'|'monitor'|null), contacts_today (calls+visits since midnight IST), contact_cap (currently 3; read it, never hardcode). Use for the agent worklist, sorted by risk_score desc.
View agent_workload: agent_id, full_name, branch_id, home_pincode, max_active_cases, active_cases.
Tables (read): cases (also borrower_id, account_id, version, created_at, updated_at), risk_scores (case_id, score, band, reasons = array of {factor, points, detail}, model_version, computed_at; newest row = current explanation), case_events (case_id, actor_id, event_type, payload, created_at = the case timeline), visits (id, case_id, agent_id, checked_in_at, lat, lng, accuracy_m, outcome), call_logs (id, case_id, agent_id, called_at, duration_s, outcome), borrower_notes (id, case_id, agent_id, body, language, source 'typed'|'voice', sentiment (-1|0|1, set by the server, may be null), recorded_at, created_at), promises_to_pay (id, case_id, promised_date, promised_amount, status 'open'|'kept'|'broken', created_by, created_at, resolved_at), payments (id, case_id, amount, method, status 'initiated'|'confirmed'|'failed', short_url, receipt_no, confirmed_at, failure_reason, created_at), nudges (see section 7), disputes (id, case_id, raised_by, reason, status 'open'|'under_review'|'resolved'|'rejected', owner_id, resolution_note, created_at, resolved_at), profiles (id, full_name, role, branch_id, region_id, phone, is_active), agent_profiles (agent_id, home_pincode, dpd_buckets, max_active_cases, recovery_score), branches (id, region_id, name, city, state, pincode), regions (id, name, state), config (key, value), borrowers (masked fields, city, state, pincode, preferred_language, nudge_consent), borrower_pii and loan_accounts (Agent/L2 only: full_name, phone, email, address / account_number, product, emi_amount, outstanding_amount).

## 5. Writing data (always with the signed-in user's session; generate ids on the client with crypto.randomUUID())
Direct inserts, ONLY these columns, and agent_id / created_by / raised_by must equal the signed-in user id:
- visits: id, case_id, agent_id, checked_in_at, lat, lng, accuracy_m, outcome ('met_borrower'|'not_home'|'address_not_found'|'refused'|'promise_made'|'paid_on_spot')
- call_logs: id, case_id, agent_id, called_at, duration_s, outcome ('connected'|'no_answer'|'busy'|'switched_off'|'wrong_number'|'refused')
- borrower_notes: id, case_id, agent_id, body (1-4000 chars), language, source ('typed'|'voice'), recorded_at
- promises_to_pay: id, case_id, promised_date (today to +60 days), promised_amount (<= overdue_amount), created_by. Only one open promise per case.
- disputes: id, case_id, raised_by, reason (min 5 chars). Routed automatically to the branch L2 manager. Only one open dispute per case.
RPCs:
- sync_agent_batch(p_items): the OFFLINE QUEUE, max 200 items in recorded order. Items: {kind:'visit',id,case_id,checked_in_at,lat,lng,accuracy_m,outcome} | {kind:'call',id,case_id,called_at,duration_s,outcome} | {kind:'note',id,case_id,body,language,source,recorded_at} | {kind:'promise',id,case_id,promised_date,promised_amount}. Returns per item {id, kind, status:'accepted'|'duplicate'|'rejected', error?}. Treat accepted and duplicate as synced; keep rejected items visible with the error. Re-sending a batch is always safe.
- reassign_case(p_case_id, p_agent_id, p_reason): managers only, within their scope, agent must be in the same branch and under capacity, reason required.
- resolve_dispute(p_dispute_id, p_outcome 'resolved'|'rejected', p_note): the owning manager or a manager in scope; note required.
Server action: collectPayment(caseId, amount) in src/app/actions/payments.ts returns {ok:true, paymentId, shortUrl, amount, reused} or {ok:false, error}. Only the assigned agent or the branch L2 manager. Amount must be <= amount_remaining. Show shortUrl as a QR code plus copyable link.

## 6. Contact rules (enforced by the database; the UI should also prevent and explain)
Calls and visits are allowed only 08:00-19:00 IST, judged by when the activity HAPPENED (so offline items use their recorded time). Max contact_cap calls+visits per case per day (contacts_today shows usage). Only the assigned agent can log activity. Nothing on paid/closed cases. Activity older than 72 hours cannot sync. Disable the buttons outside the window and at the cap, with a clear reason.

## 7. Flows
Statuses (cases.status): new, assigned, in_progress, promise_made, digital_nudged, dispute, escalated, paid, closed. Channels: unrouted, field, digital.
'escalated' = a broken promise needs a manager (cleared by reassign_case, which sets it back to 'assigned').
case_events.event_type values: case_created, risk_scored, allocated, reassigned, visit_logged, call_logged, note_added, promise_created, promise_kept, promise_broken (payload.next_action = follow_up_visit | manager_escalation), dispute_raised, dispute_resolved, dispute_rejected, payment_confirmed, payment_failed, payment_amount_mismatch, nudge_sent, nudge_blocked, nudge_failed.
Payments: agent calls collectPayment, borrower pays via the link, the webhook confirms, the case becomes 'paid' only when confirmed payments cover overdue_amount (partial payments are possible: use amount_recovered / amount_remaining). Subscribe to Supabase Realtime on public.cases and public.payments so open screens update. Receipt view: built from a confirmed payments row (receipt_no like RIQ-20261206-000001, amount, method, confirmed_at, account_masked).
Voice notes: voice-to-text happens on the SERVER. POST /api/notes/transcribe, multipart/form-data, signed-in agents only. Fields: audio (file) and language ('hi'|'mr'|'kn'|'gu'|'en', BCP-47 forms also work, or 'unknown'). Record with MediaRecorder and send the blob as-is (WebM/Opus and MP4/AAC are accepted). HARD LIMITS: 30 seconds and 2 MB per clip (auto-stop at 29 s; several clips can be appended). Success 200: {text, language:'mr-IN', provider:'sarvam'|'mock'}; use `language` when saving the note. Errors (JSON {error}): 401, 403, 400 audio_required|audio_empty|unsupported_language|audio_rejected, 413 audio_too_large, 415 unsupported_type, 422 no_speech, 429 rate_limited (30 per 10 min), 503 busy, 502/503 unavailable -> offer "Type instead". Flow: record -> upload -> show an EDITABLE transcript -> agent reviews -> save as note with source 'voice' and recorded_at = when recorded. Never auto-save an unreviewed transcript. Offline: store the clip in IndexedDB with its recorded_at, show "Transcription pending", transcribe on reconnect, then ask the agent to review. Show a "demo transcript" badge when provider === 'mock'.
Nudges (SMS/email with payment link, receipts): sent by the server on a schedule; there is no send button. Read public.nudges per case: id, case_id, channel ('sms'|'email'|'whatsapp'), kind ('payment_link'|'receipt'), status ('queued'|'sent'|'delivered'|'failed'|'blocked'), blocked_reason, attempts, sent_at, created_at. It holds NO phone numbers, emails or message text. Labels for blocked_reason: quiet_hours "Outside contact hours (08:00-19:00)", daily_cap "Daily limit reached", weekly_cap "Weekly limit reached", no_consent "Borrower opted out", dispute_open "Paused: open dispute", case_closed "Case already paid or closed", no_contact_channel "No contact details", channel_unavailable "Channel not available yet" (WhatsApp is roadmap), demo_not_allowlisted "Demo mode: not sent", fake_number "Demo number: not sent", no_payment_link or link_unavailable "Payment link not available".

## 8. Realtime
public.cases, public.payments and public.visits are in the Realtime publication (row-level security applies). Use it for live status and "live field activity".

## 9. Formatting
Rupees: Intl.NumberFormat('en-IN') with the rupee sign (for example ₹1,23,456). Dates and times in IST. Masked data is shown exactly as given.

## 10. Not available yet (ask the backend chat; do not invent)
CSV import screen, user administration. Until they exist, build the screens with honest empty states or clearly labelled sample data that I approve.

## 11. Dashboards, sentiment, leaderboard, learning loop (all read with the user's session; scoped by role automatically)
Views (one row unless noted):
- dashboard_kpis: total_cases, open_cases, paid_cases, escalated_cases, dispute_cases, default_cases, overdue_total, recovered_total, collection_rate_pct, estimated_cost, cost_per_100_recovered, cost_per_recovered_case, open_promises, broken_promises_30d, visits_total, calls_total. Cost uses ASSUMED unit costs from config.cost_model: label it "estimated, based on assumed unit costs".
- dashboard_ageing (rows per dpd_bucket): open_cases, overdue_amount, amount_remaining.
- collections_by_day (rows): day (IST date), payments, amount. Filter the window you need.
- dashboard_by_branch (rows): branch_id, branch_name, city, state, region_name, total_cases, open_cases, overdue_total, recovered_total, collection_rate_pct. Only branches with visible cases appear.
- agent_performance (rows): agent_id, full_name, branch_id, active_cases, paid_cases, recovered_amount, assigned_overdue, recovery_rate_pct, visits_30d, calls_30d, promises_kept_30d, promises_broken_30d. An agent sees only themselves (use it for their progress view); managers see their agents.
- live_field_activity (rows, last 24 h): id, agent_id, agent_name, case_id, account_masked, city, checked_in_at, lat, lng, accuracy_m, outcome. Subscribe to Realtime on visits for live updates.
- case_sentiment (per case): case_id, city, state, masked_name, notes_count, avg_sentiment (-1..1, last 5 notes), last_note_at, label. city_sentiment: state, city, borrowers_with_notes, notes_count, avg_sentiment, label. state_sentiment: state, cities, borrowers_with_notes, notes_count, avg_sentiment, label. label is 'positive'|'neutral'|'negative'|'insufficient_data' (city/state need min_borrowers, currently 3). Show insufficient_data honestly, never a color or guess.
- borrower_notes now has sentiment (-1|0|1), sentiment_score and sentiment_terms (the matched words) computed by the server; show terms as the explanation. Sentiment is keyword-based (draft lexicon in 5 languages): label it "keyword-based".
RPC branch_leaderboard(p_days default 30): rows {rank, agent_id, full_name, recovered_amount, cases_paid, visits, promises_kept, is_me}. Agent and L2 get their branch, L1 their region, Executive all agents. Tied scores share a rank; if everyone has 0 recovered, show "No recoveries in this period yet" instead of a ranking.
Learning loop (L1 manager and Executive only): RPC propose_risk_weights() returns {result:'created'|'pending_exists'|'insufficient_data'|'no_change', proposal_id?, recovered_cases?, unrecovered_cases?}. Table weight_proposals (select): id, current_weights, proposed_weights, metrics ({recovered_cases, unrecovered_cases, method, factors:{<factor>:{mean_recovered, mean_unrecovered, effect, delta_points}}}), status ('pending'|'approved'|'rejected'), reviewed_by, review_note, created_at, reviewed_at. RPC review_weight_proposal(p_id, p_decision 'approved'|'rejected', p_note): note required; approval changes config.risk_weights and rescores every open case. Show current vs proposed weights per factor with the evidence, and an Approve/Reject form with a required note. Needs at least 10 recovered and 10 unrecovered cases, otherwise show "Not enough outcomes yet".
Demo data: config key demo_data = true means seeded demo activity exists; show a small "Demo data" badge.
```[cite: 1]
## 12. Hardening changes
- case_events visit_logged payload is now {outcome, at}. Coordinates live only in visits (lat, lng); read them from there.
- Retention: after the retention period, closed cases show borrower_pii.full_name = 'Anonymised' with phone/email/address null; render "Anonymised (retention policy)" instead of an error. Note text of such cases reads "[removed by retention policy]".
- Executive audit page: select from audit_log (id, created_at, actor_id, actor_role, action, entity, entity_id, old_data, new_data, row_hash, chain_v) ordered by id desc with pagination. Free text (note bodies, dispute text, coordinates, case event payloads) appears as "[redacted]" in old_data/new_data by design.
- RPC verify_audit_chain() (Executive only) returns {ok, rows_total, legacy_rows, chain_rows, content_mismatches, broken_links, forks, genesis_rows, head, tail_matches_head}. Add a "Verify audit trail" button: green "Audit trail intact" when ok is true, otherwise a red summary of the counts. Show the head hash (first 12 chars) and the numbers.
- The app sends a Content-Security-Policy (report-only until switched to enforce). Do not load third-party scripts, fonts or CDNs; self-host everything. Allowed outside origins: Supabase (API and realtime) and OpenStreetMap tiles for images. Any other origin needs a request to the backend chat.


## 13. Operations pages (staff)
Portfolio import (L1 manager and Executive only). POST /api/portfolio/import, JSON {csv, mode:'preview'|'commit', skipInvalid?, filename?}. Session cookie. csv is the file text (max about 1 MB, 1000 rows). Columns (header names, any order): account_number, borrower_ref, full_name, phone, email*, address*, city, state, pincode, language* (en|hi|mr|kn|gu), branch_name, product, emi_amount, outstanding_amount, overdue_amount, missed_emis, overdue_since (YYYY-MM-DD). (* optional)
- preview 200: {ok, totalRows, validRows, invalidRows, newAccounts, existingAccounts, errorCount, errors:[{row, account?, message}] (max 50)}. Row numbers count the header as row 1. Nothing is stored.
- commit 200: {ok, importId, inserted, updated, unchanged, rejected, skippedInvalid, rescored, allocated, errors}. If any row is invalid and skipInvalid is not true: 422 {ok:false, reason:'validation', errors}. Fatal file problems: 400 {ok:false, fatal:'...'}. 401/403/413/415 as usual (L2 and agents get 403).
- Flow: choose file, read text in the browser, preview, show counts and the first errors, "Import N valid rows" (with a "skip invalid rows" checkbox), then commit and show the result. Scoring, routing and allocation run automatically. L1 managers can import only into branches of their region and cannot overwrite another region's accounts.
- Import history: select from import_runs (id, actor_id, filename, rows_total, inserted, updated, unchanged, rejected, skipped_invalid, created_at); Executive sees all, L1 their own.
Policy control (Executive edits; L1 and L2 read via config): RPC update_policy(p_key, p_value, p_reason); reason required (min 3 chars); errors are readable messages. Editable keys and rules: field_risk_threshold (whole 1-100; re-scores and re-allocates), default_missed_emis (whole 1-12), nudge_caps {per_day 1-5, per_week per_day-14}, agent_contact_caps {per_day 1-10}, quiet_hours {start 'HH:MM' <= 19:00, end 'HH:MM' >= 08:00, tz 'Asia/Kolkata'} (the contact window can only be narrowed, never widened beyond 08:00-19:00), offline_max_age_hours (1-168), retention {closed_case_days 30-3650, gateway_payload_days 7-365, transcription_log_days 7-365}, cost_model {visit, call, sms, email: 0-10000}, sentiment_thresholds {positive 0.05-0.9, negative -0.9 to -0.05, min_borrowers 1-50}, lender_name (2-60 chars), contact_exclusions {dates:['YYYY-MM-DD',...] (max 100), weekdays:[0..6] (0=Sunday, max 6)}. risk_weights is NOT editable here (learning loop only). History: select from policy_changes (key, old_value, new_value, reason, changed_by, created_at), readable by L1 and Executive. Show each setting with its limits, a required reason field, and the history.
Excluded days: contact_exclusions is enforced for field visits and calls and for reminders. New messages: "Contact is not permitted on <date> (policy exclusion: excluded_date|excluded_weekday)". New nudges.blocked_reason values: excluded_date "Policy: no contact on this date", excluded_weekday "Policy: no contact on this weekday".
Reconciliation (L2, L1, Executive; scoped): view reconciliation_summary (confirmed_count, confirmed_amount, pending_count, pending_amount, failed_count, exception_count); view reconciliation_exceptions (kind, severity 'high'|'medium'|'low', case_id, payment_id, amount, detected_at, detail). kind: amount_mismatch (a gateway payment did not match the expected amount; detail has expected_paise and received_paise), stale_pending (link unpaid for more than 3 days), failed_link (expired, cancelled or gateway error; detail.reason), recovered_drift (case total differs from confirmed payments), paid_without_payment. Link each row to its case.
Outreach performance (scoped): outreach_by_day (day, channel, kind, sent, failed, blocked, queued); outreach_blocked_reasons (reason, nudges; last 30 days; label with the nudge reason labels); outreach_conversion (reminders_sent, paid_within_7_days). Label the conversion "payments within 7 days of a reminder" and say it shows association, not cause.
Segments (scoped): portfolio_segments (dpd_bucket, risk_band 'low'|'medium'|'high'|'unscored', behaviour 'not_contacted'|'contacted'|'promise_open'|'broken_promise'|'dispute', cases, amount_remaining, avg_score). Label it "rule-based segments". Show as a table or heat grid with a link to the filtered case list.

### 14.1 Borrower portal HTTP API (no staff login; page lives at /p/[token])
All POSTs need header `x-riq-portal: 1` and JSON bodies; all responses are no-store. The session is an httpOnly cookie set by the server (never readable by JS); the page sends nothing extra. The raw token from the URL is sent only to /link and /otp/*.
POST /api/borrower/link {token} -> {status:'ok', masked_phone, has_email} | {status:'invalid'|'expired'|'revoked'|'locked', retry_after_s?}
POST /api/borrower/otp/request {token, channel?:'sms'|'email'} -> {ok:true, channel, sent_to, demo_notice?, demo_code?} | {ok:false, reason:'invalid'|'expired'|'revoked'|'locked'|'rate_limited'|'no_contact'|'send_failed'|'link_unavailable', retry_after_s?}
POST /api/borrower/otp/verify {token, code (6 digits)} -> {ok:true} (cookie set) | {ok:false, reason:'wrong_code'|'locked'|'no_active_code'|'invalid'|..., attempts_left?, retry_after_s?}
GET /api/borrower/me -> {summary, payments, messages} (shapes in section 14); 401 {error:'session_expired'|'session_required'} means show the code screen again.
GET /api/borrower/receipt/[ref] -> {receipt_no, amount, method, paid_at, account_masked, lender_name} | 404
POST /api/borrower/pay {} -> {url} (open it; it is the Razorpay payment link) | 409 case_closed | 503 link_unavailable
POST /api/borrower/logout {} -> {ok:true}
429 {error:'too_many_requests'} and 503 {error:'unavailable'} can occur on any call. UX: 30 s resend countdown, show masked destination, 5 attempts then a 30 minute lock, show friendly copy for each reason. If demo_notice is present, show it. demo_code appears only in demo deployments: show it as "Demo code".
OTP messages are English only for now (limitation). Staff APIs are unchanged; "/" is public, signed-in staff are redirected to their role home by the proxy.

## 15. Agent map and visit suggestions
rpc suggest_visits({p_limit?: 1-50, default 15}): active agents only (others get 42501). Returns:
{generated_at, origin:{lat,lng}|null, origin_basis:'last_visit_today'|'home'|'home_pincode'|'none',
 window:{open, start, end, reason:null|'quiet_hours'|'excluded_date'|'excluded_weekday'}, locations_are, method,
 areas:[{pincode, area, city, lat, lng, distance_km, cases, amount_remaining, score}],
 cases:[{case_id, account_masked, masked_name, status, pincode, area, city, lat, lng, location_known, distance_km,
         score, amount_remaining, dpd, next_action, contacts_left, reasons:[{factor, points, detail}]}]}
factor is one of risk, dpd, promise, next_action, amount, distance. Points add up to the score (never below 0).
UI rules: tiles from OpenStreetMap only (CSP), with the credit "(c) OpenStreetMap contributors"; install the map library through npm, never a CDN.
Pins are pincode-area centroids: label them "approximate area, not the borrower's address". Cases with location_known=false are listed but not pinned.
Never call this AI or a prediction; show the reasons. "Navigate" is a link out to a maps app using the area's lat/lng. When window.open is false, show the reason.
Refresh after each check-in (the origin moves to last_visit_today). pincode_geo is read-only reference data.

## 16. Voice note errors (POST /api/notes/transcribe)
Error responses are {error, reason?, provider?}. provider = {status, code, request_id}; request_id is safe to show as a support reference (never contains audio, text or personal data).
400 audio_rejected, with reason: audio_too_long (clip is over 30 seconds: ask for a shorter note), audio_unreadable (empty or corrupt: record again), audio_type (unsupported format), audio_too_large.
502 unavailable, with reason: provider_request_error (our request was wrong, not the recording: show a generic failure and do not blame the audio), provider_auth, provider_quota, provider_error.
503 busy (reason rate_limited): retry with backoff. 422 no_speech and all earlier codes are unchanged.
Offline queue: retry later on provider_error and busy; do not auto-retry provider_request_error, provider_auth or provider_quota.
Limit: the provider accepts at most 30 seconds of audio per request.

## 17. Borrower disputes and help requests
POST /api/borrower/dispute {reason (5-500 chars)} -> {ok:true, status:'open'} | {ok:false, reason:'invalid_reason'|'already_open'|'case_closed'|'unavailable'} with HTTP 400/409/409/503.
POST /api/borrower/request {kind:'callback'|'hardship'|'extension'|'settlement', note?(max 300), window?:'morning'|'afternoon'|'evening'} -> {ok:true, kind, status:'open'} | {ok:false, reason:'invalid_kind'|'invalid_note'|'invalid_window'|'already_open'|'rate_limited'|'case_closed'|'unavailable'} with HTTP 400/409/429/503.
Both need the portal session cookie and the x-riq-portal header. GET /api/borrower/me now also returns summary.requests: [{kind, status:'open'|'in_progress'|'resolved'|'declined', created_at, resolved_at}], newest first. Never show staff notes or names.
A dispute makes the case status 'dispute' (summary.status 'dispute_under_review'); it is closed by staff.
Staff side:
disputes.raised_by can now be null and disputes.source is 'staff' or 'borrower'. Show "Borrower (portal)" when source='borrower'; never assume raised_by exists.
View assistance_worklist (agents and L2 managers only): id, case_id, kind, status, note, preferred_window, owner_id, created_at, resolved_at, resolution_note, account_masked, masked_name, city, amount_remaining, dpd.
rpc resolve_assistance_request({p_id, p_status:'in_progress'|'resolved'|'declined', p_note?}): only the owner or an executive; resolved and declined need a note of 5-500 chars. Errors: 42501 not allowed, 23514 already closed or note missing, P0002 not found.
New case-trail event types: assistance_requested (no actor) and assistance_updated (the staff actor). The existing dispute_raised event has no actor for borrower disputes.
Executives and L1 managers cannot read request notes; counts for their dashboards are not built yet.## 14. Borrower portal (no borrower accounts)

A borrower opens a personal link from a reminder (SMS or email), proves it is them with a 6-digit code sent to their registered phone or email, and then gets a short session. The browser never talks to the database for any of this: the frontend only calls the `/api/borrower/*` routes in 14.1. The page lives at `/p/[token]` and is public (no staff layout, no staff login, no analytics or third-party scripts).

Link and session rules (enforced by the database):
- A link is a random 256-bit token; only its hash is stored. It expires after 7 days, is revoked when the case is paid or closed, and at most 5 links stay active per case (older ones are revoked).
- A code is valid for 10 minutes. A new code can be requested after 30 seconds, at most 3 per hour per link and 6 per day per case. 5 wrong codes lock the link for 30 minutes; 3 lockouts in a day revoke it.
- A session ends after 15 idle minutes or 60 minutes in total. After full payment, an already-open session stays read-only (receipt view) until it expires; no new login is possible.
- Codes are sent through the same demo guard and allowlists as reminders. OTP messages are English only for now.

The data a borrower sees (`GET /api/borrower/me` returns `{summary, payments, messages}`):
- `summary`: `lender_name`, `status` (`payment_due` | `promise_recorded` | `dispute_under_review` | `paid` | `closed`), `case_open`, `account_masked`, `masked_name`, `language` (en, hi, mr, kn, gu), `product`, `emi_amount`, `outstanding_amount`, `overdue_amount`, `amount_recovered`, `amount_remaining`, `missed_emis`, `overdue_since`, `days_past_due`, `open_promise` ({date, amount} or null), `dispute` ({status, raised_at, resolved_at} or null), `pending_payment` ({amount, created_at, url} or null), `requests` (list of {kind, status, created_at, resolved_at}, newest first), `contact_window` ({start, end, tz}), `reminder_limits` ({per_day, per_week}).
- `payments`: list of `{ref, amount, method, status ('confirmed' | 'initiated'), receipt_no, at}`.
- `messages`: list of `{at, channel, kind}` for sent reminders only. Never message text and never blocked items.
- Never shown: risk score, agent notes, sentiment, GPS, internal statuses, staff names or ids.

### 14.1 HTTP API
Every POST needs the header `x-riq-portal: 1` and a JSON body. Responses are never cached. The session is an httpOnly, SameSite=Strict cookie set by the server; the page cannot read it and sends nothing extra. The raw token from the URL goes only to `/link` and `/otp/*`.
- `POST /api/borrower/link {token}` returns `{status:'ok', masked_phone, has_email}` or `{status:'invalid'|'expired'|'revoked'|'locked', retry_after_s?}`.
- `POST /api/borrower/otp/request {token, channel?:'sms'|'email'}` returns `{ok:true, channel, sent_to, demo_notice?, demo_code?}` or `{ok:false, reason:'invalid'|'expired'|'revoked'|'locked'|'rate_limited'|'no_contact'|'send_failed'|'link_unavailable', retry_after_s?}`.
- `POST /api/borrower/otp/verify {token, code}` returns `{ok:true}` (cookie set) or `{ok:false, reason:'wrong_code'|'locked'|'no_active_code'|'invalid'|..., attempts_left?, retry_after_s?}`.
- `GET /api/borrower/me` returns the data above. 401 `{error:'session_expired'|'session_required'}` means show the code screen again.
- `GET /api/borrower/receipt/[ref]` returns `{receipt_no, amount, method, paid_at, account_masked, lender_name}` or 404.
- `POST /api/borrower/pay {}` returns `{url}` (open it: it is the Razorpay payment link), 409 `case_closed`, or 503 `link_unavailable`.
- `POST /api/borrower/dispute {reason}` and `POST /api/borrower/request {kind, note?, window?}`: see section 17.
- `POST /api/borrower/logout {}` returns `{ok:true}`.
- Any call can also return 429 `{error:'too_many_requests'}` or 503 `{error:'unavailable'}`.

UX rules: show the masked destination, a 30 second resend countdown, the attempts left, and friendly copy for every reason above. If `demo_notice` is present show it. `demo_code` appears only on demo deployments: show it as "Demo code" and never on a production-like deployment.

## 15. Agent map and visit suggestions
`rpc suggest_visits({p_limit?: 1-50, default 15})`: active field agents only (others get 42501). It returns:
`{generated_at, origin:{lat,lng}|null, origin_basis:'last_visit_today'|'home'|'home_pincode'|'none', window:{open, start, end, reason:null|'quiet_hours'|'excluded_date'|'excluded_weekday'}, locations_are, method, areas:[{pincode, area, city, lat, lng, distance_km, cases, amount_remaining, score}], cases:[{case_id, account_masked, masked_name, status, pincode, area, city, lat, lng, location_known, distance_km, score, amount_remaining, dpd, next_action, contacts_left, reasons:[{factor, points, detail}]}]}`
- `factor` is one of risk, dpd, promise, next_action, amount, distance. The points add up to the score (never below 0). The score is a transparent priority, not a prediction.
- Pins are pincode-area centroids from the India Post directory, not addresses. Label them "approximate area, not the borrower's address". Cases with `location_known=false` are listed but not pinned. About 18 of 275 pincodes in the six demo cities have no usable coordinates.
- Map tiles come from OpenStreetMap only (the CSP allows only that origin). Show "(c) OpenStreetMap contributors". Install the map library through npm; never load it from a CDN.
- "Navigate" is a link out to a maps app using the area's lat/lng. Never embed a third-party map or call a maps API from the page.
- When `window.open` is false, show the reason and do not prompt for visits. Refresh after each check-in (the origin moves to `last_visit_today`).
- `pincode_geo` is read-only reference data.

## 16. Voice note errors (POST /api/notes/transcribe)
Error responses are `{error, reason?, provider?}`. `provider` is `{status, code, request_id}`; `request_id` is safe to show as a support reference (it never contains audio, text or personal data).
- 400 `audio_rejected`, with reason `audio_too_long` (over 30 seconds: ask for a shorter note), `audio_unreadable` (empty or corrupt: record again), `audio_type` (unsupported format) or `audio_too_large`.
- 502 `unavailable`, with reason `provider_request_error` (our request was wrong, not the recording: show a generic failure and do not blame the audio), `provider_auth`, `provider_quota` or `provider_error`.
- 503 `busy` (reason `rate_limited`): retry with backoff. 422 `no_speech` and all earlier codes are unchanged.
- Offline queue: retry later on `provider_error` and `busy`; do not auto-retry `provider_request_error`, `provider_auth` or `provider_quota`.
- Limit: the provider accepts at most 30 seconds of audio per request.

## 17. Borrower disputes and help requests
- `POST /api/borrower/dispute {reason (5-500 chars)}` returns `{ok:true, status:'open'}` or `{ok:false, reason:'invalid_reason'|'already_open'|'case_closed'|'unavailable'}` with HTTP 400, 409, 409 or 503.
- `POST /api/borrower/request {kind:'callback'|'hardship'|'extension'|'settlement', note?(max 300), window?:'morning'|'afternoon'|'evening'}` returns `{ok:true, kind, status:'open'}` or `{ok:false, reason:'invalid_kind'|'invalid_note'|'invalid_window'|'already_open'|'rate_limited'|'case_closed'|'unavailable'}` with HTTP 400, 409, 429 or 503. One request of each kind can be open at a time; at most 6 per case per day.
- A dispute makes the case status `dispute`; staff close it. Never show staff notes or names to the borrower.

Staff side:
- `disputes.raised_by` can now be null and `disputes.source` is `staff` or `borrower`. Show "Borrower (portal)" when `source='borrower'`; never assume `raised_by` exists.
- View `assistance_worklist` (agents and L2 managers only): `id, case_id, kind, status, note, preferred_window, owner_id, created_at, resolved_at, resolution_note, account_masked, masked_name, city, amount_remaining, dpd`.
- `rpc resolve_assistance_request({p_id, p_status:'in_progress'|'resolved'|'declined', p_note?})`: only the owner or an executive; `resolved` and `declined` need a note of 5-500 characters. Errors: 42501 not allowed, 23514 already closed or note missing, P0002 not found.
- Case-trail event types: `assistance_requested` (no actor) and `assistance_updated` (the staff actor). The existing `dispute_raised` event has no actor for borrower disputes.
- Executives and L1 managers cannot read request notes (a borrower's free text may contain personal data). Counts for their dashboards are not built.

## 18. Public routes and redirects
- Public: `/` (landing page), `/login`, `/p/*` (borrower page), `/api/borrower/*`, `/api/health` and `/api/webhooks/*`. Everything else needs a signed-in staff user (or a bearer token on routes that accept one).
- A signed-in staff user who opens `/` or `/login` is redirected to their home: agent `/agent`, L1 and L2 manager `/manager`, executive `/executive`.
- Static files (images, fonts, js, css, webmanifest, txt, xml) skip the sign-in check, so a service worker and manifest work for signed-out visitors.
- The landing page must not read from the database. Any case shown on it is sample data and must say "Sample data".
