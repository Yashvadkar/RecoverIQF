# RecoverIQ guardrails (always apply)
You are building the FRONTEND of RecoverIQ, a debt-collections platform for a hackathon final. The backend is finished, tested and PROTECTED. Work only on git branch `frontend-v2`, never on `main`.

## 1. Allowed to change
src/app/** (except the protected files below), src/components/**, src/features/**, src/hooks/**, src/lib/ui/**, src/lib/format.ts, src/lib/utils.ts, src/app/globals.css, src/app/layout.tsx, public/**, docs/FRONTEND_PLAN.md, docs/BACKEND_REQUESTS.md, docs/DESIGN.md (only to record decisions), package.json (dependencies only, see section 4).

## 2. PROTECTED: never create, edit, rename or delete
supabase/, scripts/, .github/, .agents/, vercel.json, next.config.ts, tsconfig.json, postcss.config.mjs, eslint.config.mjs, src/proxy.ts, src/types/database.ts, src/lib/supabase/, src/lib/auth.ts, src/lib/payments.ts, src/lib/razorpay.ts, src/lib/nudges/, src/lib/speech/, src/app/api/, src/app/actions/, src/app/login/actions.ts, docs/BACKEND_CONTRACT.md,"src/lib/api-auth.ts", "src/lib/portfolio/", "src/lib/borrower/" and every .env* file.
If a protected file seems to need a change, STOP. Append "I need X because Y" to docs/BACKEND_REQUESTS.md and continue with other work. The owner takes it to the backend.

## 3. Commands
NEVER run: any `supabase` command; git push; git reset --hard; git clean; git checkout main; recursive deletes (except the .next folder); npm run seed, import:demo, engine:run, nudges:run, sweep:promises, seed:activity, or any verify:* / smoke script (they act on the real database, only the owner runs them); any request to the deployed site; anything that reads .env files; npm audit fix --force.
ALLOWED: npm run dev, build, lint, guard; npx tsc --noEmit; git status, diff, add, commit, log on frontend-v2; npm install of approved packages; npx shadcn@latest add <component> after telling the owner.

## 4. Packages
Pre-approved: motion, qrcode, leaflet, react-leaflet, three, @react-three/fiber, @react-three/drei (only if truly needed), and matching @types/*. Anything else must be listed in the plan and approved first. Pin EXACT versions (no ^ or ~). Check compatibility with the React and Next versions in package.json before installing. No package with an install script unless the owner approves.

## 5. Security rules for all UI code
- Never use the service-role client, or import anything under src/lib/supabase/admin.ts, in UI code. All data access uses the signed-in user's session.
- Every role page starts with requireRole(...). UI role checks are convenience only; row-level security is the real control.
- No dangerouslySetInnerHTML, eval, new Function, inline <script>, or third-party scripts, fonts, CDNs, analytics or external images. Self-host everything. The Content-Security-Policy allows only: this site, Supabase (API and realtime), OpenStreetMap tiles.
- External links (payment links) only if they start with https://, opened with rel="noopener noreferrer".
- No PII in URLs, query strings, logs, console output, localStorage or sessionStorage. Remove console.log before finishing. Unexpected errors show a generic message; database business-rule messages are shown as-is (they are written to be readable).
- Never show raw PII to roles that only receive masked data. Never fake or optimistically set money, status or "paid".
- Validate every form with zod before sending. Generate ids with crypto.randomUUID().
- QR codes are generated locally with the `qrcode` package, never through an external service.

## 6. Truthfulness
Never invent data, columns, endpoints or numbers. Use only docs/BACKEND_CONTRACT.md and the generated types. No mock data in committed screens: if data is missing, show an honest empty state. Show a small "Demo data" badge when config key demo_data is true.

## 7. Workflow
- Use Planning mode for each phase and wait for approval of the plan.
- One phase at a time from docs/FRONTEND_SPEC.md. Small commits on frontend-v2 with prefixes feat:, fix:, chore:.
- After each task run: npx tsc --noEmit, npm run lint, npm run build, npm run guard. Fix failures before continuing.
- At the end of every phase STOP and report: files changed, command results, backend requests, open questions. Do not start the next phase until the owner says so.