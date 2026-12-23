# RecoverIQ final QA checklist

Freeze: features stop on 2 Jan 2027. Submit before 5 Jan. Nothing below adds features; it only proves what exists.

## 1. Automated (one command)
1. Window 1: `npm run dev`. Leave it running.
2. Window 2: `npm run qa`. It resets the demo data, rescores, runs every `verify:*` suite in order and prints one summary.
3. Clean means: `QA CLEAN`, no FAILED, no SKIPPED. Paste only the FAIL lines if something breaks. Full output is in `qa-last-run.log` (never commit it).
4. Also run: `npx tsc --noEmit`, `npm run lint`, `npm run build`, `npm run guard` (on the frontend branch), `npm run preflight`.
5. When it is clean, load the demo data again for the live demo: `npm run seed:activity`.

## 2. Manual walk-through (use the real browser, DevTools console open, zero red errors)
Agent (rahul.shinde@recoveriq.demo)
- [ ] Sign in, worklist shows only own cases, offline banner works (turn the network off, record a visit, turn it on, it syncs)
- [ ] Case detail: timeline, risk reasons, collect a payment (Razorpay TEST link), voice note transcribes
- [ ] Map: pins are labelled approximate, reasons are visible, "Navigate" opens a maps app, no AI wording
Manager (L2 and L1)
- [ ] Dashboards load, charts match the numbers, reassign a case, review a weight proposal with a note
- [ ] Disputes queue, assistance requests queue (L2), resolve one with a note
Executive (anita.kulkarni@recoveriq.demo)
- [ ] Executive charts, policy edit with a reason shows in history, audit chain verifies
Borrower portal
- [ ] Open a link from a reminder, request a code, wrong code shows attempts left, right code opens the page
- [ ] Summary, payments, messages, receipt; pay now opens the payment link; dispute and help request work; logout
- [ ] A paid case's old link says it is no longer valid; an expired link says expired
Landing page
- [ ] `/` loads signed out with sample data labelled; signing in as staff and opening `/` goes to the role home
- [ ] Phone check at 360px width: landing, login, portal, agent worklist

## 3. Security spot checks
- [ ] Signed out: `/agent`, `/manager`, `/executive` redirect to `/login`; `/api/portfolio/import` returns 401
- [ ] The borrower API refuses a POST without the `x-riq-portal` header (400)
- [ ] Nothing sensitive in the browser Network tab for `/api/borrower/me` (no risk score, notes, staff ids)
- [ ] `PORTAL_ECHO_CODE` is NOT set on the live deployment
- [ ] DevTools console shows no CSP violations on every page type; then set `CSP_MODE=enforce` and repeat
- [ ] Supabase dashboard: run the Security Advisor and review every warning

## 4. Deployment readiness (live deployment, not localhost)
Names only; never paste values into chat. List the local names with:
`Get-Content .env.local | ForEach-Object { ($_ -split '=')[0] }` and make sure each exists in Vercel (Settings, Environment Variables).

| Variable | Live value |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | the live project |
| `APP_URL` | the live https URL (no trailing slash) |
| `PORTAL_SECRET` | random, 32+ characters, different from local |
| `CRON_SECRET` | same value as the GitHub secret |
| `SMS_PROVIDER`, `EMAIL_PROVIDER` | the real providers for the demo, or `console` |
| `DEMO_MODE`, `DEMO_LIVE_PHONES`, `DEMO_LIVE_EMAILS` | demo on; add the phone and email you will use on stage so borrower codes reach you |
| `SARVAM_API_KEY`, `TEXTBEE_*`, `RESEND_API_KEY`, `EMAIL_FROM` | set |
| Razorpay key id, key secret, webhook secret | TEST mode, set |
| `CSP_MODE` | `enforce` after the console is clean |
| `PORTAL_ECHO_CODE` | not set |

- [ ] Razorpay dashboard (Test mode): webhook URL is `https://<live>/api/webhooks/razorpay` with the same secret; pay a test link and see the payment turn confirmed
- [ ] GitHub: repository secrets `APP_URL` and `CRON_SECRET` exist; Actions, run the nudge workflow manually, it ends green
- [ ] `npm run smoke -- https://<live>` passes
- [ ] SQL editor: `select * from cron_status();` lists the sweeper, retention and portal-cleanup jobs
- [ ] Rotate the demo passwords (`npm run set-demo-passwords`) before sharing the URL; save the new one safely
- [ ] The morning of the demo: open the Supabase dashboard and make sure the project is active (free projects pause after inactivity)

## 5. Known limitations (say them honestly)
- Risk score, routing, visit suggestions and sentiment are rule-based and explainable. Nothing is machine-learned or predictive. The learning loop only proposes weights; a manager approves.
- Map pins are pincode-area centroids (India Post directory), not addresses. About 18 of 275 pincodes in the six demo cities have no usable coordinates and show "location unknown".
- Borrower codes and reminders are English or draft translations (hi, mr, kn, gu) awaiting native review. OTP messages are English only.
- SMS uses a demo gateway (50 per day). Email uses a sandbox that sends only to the owner's address. WhatsApp is not available.
- Delivery receipts are not tracked: reports show sent, failed and blocked, never "delivered" or "read".
- Cost figures use assumed unit costs. Voice notes are limited to 30 seconds per recording by the speech provider.
- Not built: legal notices, predictive dialer, voicebot, e-mandates, bucket roll-forward and roll-back rates (needs weeks of history).
