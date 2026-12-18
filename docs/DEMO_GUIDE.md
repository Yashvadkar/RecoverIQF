# RecoverIQ Demo Guide

## Overview
RecoverIQ is a role-scoped debt recovery operations platform built on Next.js, Supabase (RLS + Realtime), and Tailwind CSS.

## Roles & Routes
- **Sign in (`/login`)**: Use bank-issued credentials (`@recoveriq.demo`). The proxy routes signed-in users to their role home:
  - **Field Agent (`/agent`)**: Risk-sorted worklist (`case_worklist`), filters (`dpd_bucket`, `next_action`, `status`), server pagination (25/page), and `"x of cap today"` contact usage.
    - **Case Detail (`/agent/cases/[id]`)**: 8 tabs (`Overview`, `Risk reasons`, `Timeline`, `Notes`, `Visits & calls`, `Promises`, `Nudges`, `Payments`).
    - **Field Actions**: GPS check-in, call log, typed note, voice note (`/api/notes/transcribe`, 29s auto-stop, editable transcript), promise to pay, raise dispute, and collect payment (local QR code + copyable link + Realtime `Paid` confirmation).
    - **Offline & PWA**: Queued actions are stored in IndexedDB (`Dexie`) and synced via `sync_agent_batch` when back online. Signing out clears all local offline data.
  - **L2 Manager (`/manager`)**: Branch portfolio, `ReassignDialog` (`reassign_case`), `Disputes` inbox (`resolve_dispute`), `Escalations`, `Team` workload & leaderboard, and `Live Field` (Leaflet + OpenStreetMap + Realtime `visits`).
  - **L1 Manager (`/manager` + `/manager/learning`)**: Regional oversight (masked borrower data only) + Learning Loop (`propose_risk_weights` / `review_weight_proposal`).
  - **Executive (`/executive`)**: Organization KPIs, ageing & 30-day collections charts, branch comparison (`/executive/branches`), keyword-based sentiment (`/executive/sentiment`), learning loop (`/executive/learning`), immutable audit trail with `verify_audit_chain()` (`/executive/audit`), and read-only config (`/executive/config`).

## Fair-Practice & Security Notes
- Contact actions (visits and calls) are enforced between **08:00 and 19:00 IST** and capped per case per day by the database.
- Raw borrower PII is visible only to the assigned **Agent** and **L2 Manager**; **L1 Manager** and **Executive** see masked fields only.
- When `config.demo_data` is `true`, a **Demo data** badge is displayed in the shell.
