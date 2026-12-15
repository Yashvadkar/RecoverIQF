import { Router } from "express";
import { authenticateToken } from "../middleware/auth.js";
import { requireOrganization } from "../middleware/organization.js";
import { requireRoles } from "../middleware/roles.js";
import { createSupabaseUserClient } from "../lib/supabaseUser.js";
import { supabaseAdmin } from "../lib/supabaseAdmin.js";
import { sendSuccess, sendError } from "../utils/apiResponse.js";

const router = Router();

async function verifyCaseAccess(
  supabase: ReturnType<typeof createSupabaseUserClient>,
  orgId: string,
  caseId: string
) {
  return supabase
    .from("recovery_cases")
    .select("id, borrower_id")
    .eq("org_id", orgId)
    .eq("id", caseId)
    .maybeSingle();
}

async function resolveActiveAgentProfile(
  supabase: ReturnType<typeof createSupabaseUserClient>,
  orgId: string,
  userId: string
) {
  return supabase
    .from("agent_profiles")
    .select("id")
    .eq("org_id", orgId)
    .eq("user_id", userId)
    .eq("employment_status", "ACTIVE")
    .maybeSingle();
}

function getTimeInZone(date: Date, timezone: string) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: timezone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);
  const hour = parts.find((part) => part.type === "hour")?.value ?? "00";
  const minute = parts.find((part) => part.type === "minute")?.value ?? "00";
  return `${hour}:${minute}`;
}

function timeWithinWindow(
  currentTime: string,
  allowedStart: string,
  allowedEnd: string,
  quietStart: string | null,
  quietEnd: string | null
) {
  const withinAllowed =
    allowedStart <= allowedEnd
      ? currentTime >= allowedStart && currentTime <= allowedEnd
      : currentTime >= allowedStart || currentTime <= allowedEnd;

  if (!withinAllowed) return false;

  if (quietStart && quietEnd) {
    const inQuietHours =
      quietStart <= quietEnd
        ? currentTime >= quietStart && currentTime <= quietEnd
        : currentTime >= quietStart || currentTime <= quietEnd;
    if (inQuietHours) return false;
  }

  return true;
}

router.get(
  "/",
  authenticateToken,
  requireOrganization,
  requireRoles("AGENT", "L1_MANAGER", "L2_MANAGER"),
  async (req, res, next) => {
    try {
      if (!req.user || !req.organization) {
        return sendError(res, "AUTHENTICATION_REQUIRED", "Authentication and organization access are required.", 401);
      }

      const pageParam = req.query.page;
      const limitParam = req.query.limit;
      const page = pageParam === undefined ? 1 : Number(pageParam);
      const limit = limitParam === undefined ? 20 : Number(limitParam);

      if (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1 || limit > 100) {
        return sendError(res, "INVALID_PAGINATION", "Page must be positive and limit must be between 1 and 100.", 400);
      }

      const offset = (page - 1) * limit;
      const supabase = createSupabaseUserClient(req.user.accessToken);
      const { data, error, count } = await supabase
        .from("recovery_cases")
        .select("id, case_ref, dpd, missed_emi_count, overdue_amount, status, opened_at, updated_at", { count: "exact" })
        .eq("org_id", req.organization.id)
        .order("dpd", { ascending: false })
        .range(offset, offset + limit - 1);

      if (error) {
        next(error);
        return;
      }

      return sendSuccess(res, {
        cases: data ?? [],
        pagination: {
          page,
          limit,
          total: count ?? 0,
          totalPages: Math.ceil((count ?? 0) / limit),
        },
      }, "Recovery cases retrieved successfully.");
    } catch (error) {
      next(error);
    }
  }
);

router.get(
  "/follow-ups",
  authenticateToken,
  requireOrganization,
  requireRoles("AGENT", "L1_MANAGER", "L2_MANAGER"),
  async (req, res, next) => {
    try {
      if (!req.user || !req.organization) {
        return sendError(res, "AUTHENTICATION_REQUIRED", "Authentication and organization access are required.", 401);
      }

      const supabase = createSupabaseUserClient(req.user.accessToken);
      const { data, error } = await supabase
        .from("case_tasks")
        .select("id, case_id, task_title, task_description, task_type, priority, task_status, due_at, completed_at, created_at, updated_at")
        .eq("org_id", req.organization.id)
        .eq("task_status", "PENDING")
        .order("due_at", { ascending: true });

      if (error) {
        next(error);
        return;
      }

      return sendSuccess(res, { followUps: data ?? [] }, "Follow-ups retrieved successfully.");
    } catch (error) {
      next(error);
    }
  }
);

router.get(
  "/:caseId",
  authenticateToken,
  requireOrganization,
  requireRoles("AGENT", "L1_MANAGER", "L2_MANAGER"),
  async (req, res, next) => {
    try {
      if (!req.user || !req.organization) {
        return sendError(res, "AUTHENTICATION_REQUIRED", "Authentication and organization access are required.", 401);
      }

      const caseId = String(req.params.caseId);
      const supabase = createSupabaseUserClient(req.user.accessToken);
      const { data: recoveryCase, error: caseError } = await supabase
        .from("recovery_cases")
        .select("id, org_id, loan_id, borrower_id, case_ref, dpd, missed_emi_count, overdue_amount, status, opened_at, resolved_at, closed_at, created_at, updated_at")
        .eq("org_id", req.organization.id)
        .eq("id", caseId)
        .maybeSingle();

      if (caseError) {
        next(caseError);
        return;
      }
      if (!recoveryCase) {
        return sendError(res, "RECOVERY_CASE_NOT_FOUND", "The recovery case was not found or you do not have access to it.", 404);
      }

      const [
        borrowerResult,
        loanResult,
        emiResult,
        paymentOrdersResult,
        callLogsResult,
        visitLogsResult,
        notesResult,
        tasksResult,
        promisesResult,
        disputesResult,
        escalationsResult,
        contactAttemptsResult,
      ] = await Promise.all([
        supabase.from("borrowers").select("id, borrower_ref, full_name, phone_e164, email, preferred_language, status, created_at, updated_at").eq("org_id", req.organization.id).eq("id", recoveryCase.borrower_id).maybeSingle(),
        supabase.from("loan_accounts").select("id, account_ref, account_number_masked, product_type, currency, sanctioned_amount, outstanding_principal, disbursement_date, maturity_date, status, created_at, updated_at").eq("org_id", req.organization.id).eq("id", recoveryCase.loan_id).maybeSingle(),
        supabase.from("emi_records").select("id, installment_number, due_date, due_amount, principal_component, interest_component, paid_amount, paid_at, status").eq("org_id", req.organization.id).eq("loan_id", recoveryCase.loan_id).order("due_date", { ascending: true }),
        supabase.from("payment_orders").select("id, order_number, provider, amount, currency, status, paid_at, created_at, updated_at").eq("org_id", req.organization.id).eq("case_id", recoveryCase.id).order("created_at", { ascending: false }),
        supabase.from("call_logs").select("id, call_direction, call_outcome, call_started_at, call_ended_at, duration_seconds, follow_up_required, created_at").eq("org_id", req.organization.id).eq("case_id", recoveryCase.id).order("call_started_at", { ascending: false }),
        supabase.from("visit_logs").select("id, visit_status, visit_outcome, scheduled_at, visit_started_at, visit_ended_at, created_at").eq("org_id", req.organization.id).eq("case_id", recoveryCase.id).order("created_at", { ascending: false }),
        supabaseAdmin.from("borrower_notes").select("id, note_type, visibility, source_type, note_content, created_at").eq("org_id", req.organization.id).eq("case_id", recoveryCase.id).order("created_at", { ascending: false }),
        supabase.from("case_tasks").select("id, task_title, task_description, task_type, priority, task_status, due_at, completed_at, completion_notes, created_at, updated_at").eq("org_id", req.organization.id).eq("case_id", recoveryCase.id).order("due_at", { ascending: true }),
        supabase.from("payment_promises").select("id, promised_amount, currency, promised_payment_date, status, recorded_at, fulfilled_at, cancelled_at, created_at, updated_at").eq("org_id", req.organization.id).eq("case_id", recoveryCase.id).order("recorded_at", { ascending: false }),
        supabase.from("disputes").select("id, dispute_reference, dispute_category, status, raised_at, resolved_at, created_at, updated_at").eq("org_id", req.organization.id).eq("case_id", recoveryCase.id).order("raised_at", { ascending: false }),
        supabase.from("escalations").select("id, escalation_reference, escalation_type, priority, status, due_at, resolved_at, created_at, updated_at").eq("org_id", req.organization.id).eq("case_id", recoveryCase.id).order("created_at", { ascending: false }),
        supabaseAdmin.from("contact_attempts").select("id, channel, direction, compliance_decision, attempt_status, scheduled_at, attempted_at, completed_at, created_at").eq("org_id", req.organization.id).eq("case_id", recoveryCase.id).order("created_at", { ascending: false }),
      ]);

      const paymentOrders = paymentOrdersResult.data ?? [];
      const orderIds = paymentOrders.map((order: { id: string }) => order.id);
      let transactions: unknown[] = [];
      if (orderIds.length > 0) {
        const { data, error } = await supabase
          .from("payment_transactions")
          .select("id, order_id, provider, amount, currency, status, payment_method, captured_at, created_at")
          .eq("org_id", req.organization.id)
          .in("order_id", orderIds)
          .order("created_at", { ascending: false });
        if (!error) transactions = data ?? [];
      }

      const isManager =
        req.organization.role === "L1_MANAGER" ||
        req.organization.role === "L2_MANAGER";
      const visibleNotes = (notesResult.data ?? []).filter((note) =>
        note.visibility === "INTERNAL" ||
        note.visibility === "BORROWER_VISIBLE" ||
        (note.visibility === "MANAGER_ONLY" && isManager)
      );

      return sendSuccess(res, {
        case: recoveryCase,
        borrower: borrowerResult.data ?? null,
        loan: loanResult.data ?? null,
        emis: emiResult.data ?? [],
        payments: { orders: paymentOrders, transactions },
        activity: {
          callLogs: callLogsResult.data ?? [],
          visitLogs: visitLogsResult.data ?? [],
          notes: visibleNotes,
          tasks: tasksResult.data ?? [],
          promises: promisesResult.data ?? [],
          disputes: disputesResult.data ?? [],
          escalations: escalationsResult.data ?? [],
          contactAttempts: contactAttemptsResult.data ?? [],
        },
      }, "Recovery case details retrieved successfully.");
    } catch (error) {
      next(error);
    }
  }
);

router.post(
  "/:caseId/contact-attempt",
  authenticateToken,
  requireOrganization,
  requireRoles("AGENT", "L1_MANAGER", "L2_MANAGER"),
  async (req, res, next) => {
    try {
      if (!req.user || !req.organization) {
        return sendError(res, "AUTHENTICATION_REQUIRED", "Authentication and organization access are required.", 401);
      }
      const caseId = String(req.params.caseId);
      const channel = String(req.body?.channel ?? "").toUpperCase();
      const outcome = String(req.body?.outcome ?? "").toUpperCase();
      const remarks = String(req.body?.remarks ?? "").trim();
      const attemptedAt = String(req.body?.attemptedAt ?? "");
      const followUpRequired = req.body?.followUpRequired === true;
      const allowedChannels = ["VOICE_CALL", "SMS", "WHATSAPP", "EMAIL"];
      const allowedOutcomes = ["ANSWERED", "UNANSWERED", "BUSY", "INVALID_NUMBER"];

      if (!allowedChannels.includes(channel)) return sendError(res, "INVALID_CONTACT_CHANNEL", "Choose a supported contact channel.", 400);
      if (!allowedOutcomes.includes(outcome)) return sendError(res, "INVALID_CONTACT_OUTCOME", "Choose a valid contact outcome.", 400);
      if (!attemptedAt || Number.isNaN(new Date(attemptedAt).getTime())) return sendError(res, "INVALID_ATTEMPT_DATE", "Provide a valid attempt date and time.", 400);
      if (remarks.length > 1000) return sendError(res, "INVALID_REMARKS", "Remarks must be 1000 characters or fewer.", 400);

      const supabase = createSupabaseUserClient(req.user.accessToken);
      const { data: recoveryCase, error: caseError } = await verifyCaseAccess(supabase, req.organization.id, caseId);
      if (caseError) { next(caseError); return; }
      if (!recoveryCase) return sendError(res, "RECOVERY_CASE_NOT_FOUND", "The recovery case was not found or you do not have access to it.", 404);

      const now = new Date();
      const { data: restrictions, error: restrictionsError } =
        await supabaseAdmin
          .from("contact_restrictions")
          .select("channel, restriction_type, starts_at, ends_at, revoked_at")
          .eq("org_id", req.organization.id)
          .eq("borrower_id", recoveryCase.borrower_id)
          .is("revoked_at", null);

      if (restrictionsError) {
        next(restrictionsError);
        return;
      }

      const activeRestriction = (restrictions ?? []).find((restriction) => {
        const startsAt = new Date(restriction.starts_at);
        const endsAt = restriction.ends_at ? new Date(restriction.ends_at) : null;
        return (
          (restriction.channel === "ALL" || restriction.channel === channel) &&
          startsAt <= now &&
          (!endsAt || endsAt >= now)
        );
      });

      if (activeRestriction) {
        return sendError(
          res,
          "CONTACT_RESTRICTED",
          "This contact is prohibited by an active borrower restriction.",
          403
        );
      }

      const { data: policies, error: policiesError } =
        await supabaseAdmin
          .from("contact_policies")
          .select("id, is_enabled, allowed_start_time, allowed_end_time, quiet_hours_start, quiet_hours_end, timezone_name, effective_from, effective_until")
          .eq("org_id", req.organization.id)
          .eq("channel", channel === "VOICE_CALL" ? "VOICE_CALL" : channel)
          .eq("is_enabled", true)
          .lte("effective_from", now.toISOString())
          .order("effective_from", { ascending: false });

      if (policiesError) {
        next(policiesError);
        return;
      }

      const policy = (policies ?? []).find((item) =>
        !item.effective_until ||
        new Date(item.effective_until) >= now
      );

      if (!policy) {
        return sendError(
          res,
          "CONTACT_NOT_ALLOWED",
          "No active contact policy allows this channel.",
          403
        );
      }

      const timezone =
        typeof policy.timezone_name === "string"
          ? policy.timezone_name
          : "Asia/Kolkata";
      const currentTime = getTimeInZone(now, timezone);
      const allowedStart = String(policy.allowed_start_time).slice(0, 5);
      const allowedEnd = String(policy.allowed_end_time).slice(0, 5);
      const quietStart = policy.quiet_hours_start
        ? String(policy.quiet_hours_start).slice(0, 5)
        : null;
      const quietEnd = policy.quiet_hours_end
        ? String(policy.quiet_hours_end).slice(0, 5)
        : null;

      if (!timeWithinWindow(currentTime, allowedStart, allowedEnd, quietStart, quietEnd)) {
        return sendError(
          res,
          "CONTACT_OUTSIDE_ALLOWED_WINDOW",
          "This contact is outside the permitted contact window.",
          403
        );
      }

      const attemptStatus = outcome === "ANSWERED" ? "DELIVERED" : outcome === "UNANSWERED" ? "SENT" : "FAILED";
      const outcomeLabel = outcome.replace(/_/g, " ");
      const attemptDate = new Date(attemptedAt).toISOString();
      const decisionReason = `Outcome: ${outcomeLabel}.${remarks ? ` Remarks: ${remarks}` : ""}`;
      const { data: attempt, error: attemptError } = await supabaseAdmin
        .from("contact_attempts")
        .insert({
          org_id: req.organization.id,
          case_id: recoveryCase.id,
          channel,
          direction: "OUTBOUND",
          compliance_decision: "ALLOWED",
          decision_reason: decisionReason,
          attempt_status: attemptStatus,
          attempted_at: attemptDate,
          completed_at: attemptDate,
          created_by_user_id: req.user.id,
          idempotency_key: `${req.user.id}-${recoveryCase.id}-${Date.now()}`,
        })
        .select("id, channel, direction, compliance_decision, attempt_status, attempted_at, completed_at, created_at")
        .single();
      if (attemptError) { next(attemptError); return; }

      if (followUpRequired) {
        const { data: agentProfile, error: profileError } =
          await resolveActiveAgentProfile(
            supabase,
            req.organization.id,
            req.user.id
          );
        if (profileError) {
          next(profileError);
          return;
        }
        if (!agentProfile) {
          return sendError(
            res,
            "ACTIVE_AGENT_PROFILE_NOT_FOUND",
            "No active agent profile exists for this organization.",
            409
          );
        }

        const followUpDate = new Date(attemptDate);
        followUpDate.setDate(followUpDate.getDate() + 1);
        const { error: taskError } = await supabase
          .from("case_tasks")
          .insert({
            org_id: req.organization.id,
            case_id: recoveryCase.id,
            assigned_to_agent_profile_id: agentProfile.id,
            created_by_user_id: req.user.id,
            task_title: "Follow-up after contact attempt",
            task_description: `Follow up after ${outcomeLabel.toLowerCase()} contact.`,
            task_type: "FOLLOW_UP",
            priority: "MEDIUM",
            task_status: "PENDING",
            due_at: followUpDate.toISOString(),
          });
        if (taskError) { next(taskError); return; }
      }
      return sendSuccess(res, attempt, "Contact attempt recorded successfully.", 201);
    } catch (error) {
      next(error);
    }
  }
);

router.post(
  "/:caseId/notes",
  authenticateToken,
  requireOrganization,
  requireRoles("AGENT", "L1_MANAGER", "L2_MANAGER"),
  async (req, res, next) => {
    try {
      if (!req.user || !req.organization) return sendError(res, "AUTHENTICATION_REQUIRED", "Authentication and organization access are required.", 401);
      const caseId = String(req.params.caseId);
      const noteContent = String(req.body?.note ?? "").trim();
      if (!noteContent) return sendError(res, "NOTE_REQUIRED", "Enter a case note.", 400);
      if (noteContent.length > 5000) return sendError(res, "NOTE_TOO_LONG", "Case notes must be 5000 characters or fewer.", 400);

      const supabase = createSupabaseUserClient(req.user.accessToken);
      const { data: recoveryCase, error: caseError } = await verifyCaseAccess(supabase, req.organization.id, caseId);
      if (caseError) { next(caseError); return; }
      if (!recoveryCase) return sendError(res, "RECOVERY_CASE_NOT_FOUND", "The recovery case was not found or you do not have access to it.", 404);

      const { data: note, error: noteError } = await supabaseAdmin
        .from("borrower_notes")
        .insert({
          org_id: req.organization.id,
          case_id: recoveryCase.id,
          created_by_user_id: req.user.id,
          note_type: "GENERAL",
          note_content: noteContent,
          visibility: "INTERNAL",
          source_type: "MANUAL",
        })
        .select("id, note_type, visibility, source_type, note_content, created_at")
        .single();
      if (noteError) { next(noteError); return; }
      return sendSuccess(res, note, "Case note saved successfully.", 201);
    } catch (error) {
      next(error);
    }
  }
);

router.post(
  "/:caseId/follow-ups",
  authenticateToken,
  requireOrganization,
  requireRoles("AGENT", "L1_MANAGER", "L2_MANAGER"),
  async (req, res, next) => {
    try {
      if (!req.user || !req.organization) return sendError(res, "AUTHENTICATION_REQUIRED", "Authentication and organization access are required.", 401);
      const caseId = String(req.params.caseId);
      const dueAt = String(req.body?.dueAt ?? "");
      const description = String(req.body?.description ?? "").trim();
      if (!dueAt || Number.isNaN(new Date(dueAt).getTime())) return sendError(res, "INVALID_FOLLOW_UP_DATE", "Provide a valid follow-up date and time.", 400);
      if (!description) return sendError(res, "FOLLOW_UP_REASON_REQUIRED", "Enter a follow-up reason.", 400);
      if (description.length > 1000) return sendError(res, "FOLLOW_UP_REASON_TOO_LONG", "Follow-up reasons must be 1000 characters or fewer.", 400);

      const supabase = createSupabaseUserClient(req.user.accessToken);
      const { data: recoveryCase, error: caseError } = await verifyCaseAccess(supabase, req.organization.id, caseId);
      if (caseError) { next(caseError); return; }
      if (!recoveryCase) return sendError(res, "RECOVERY_CASE_NOT_FOUND", "The recovery case was not found or you do not have access to it.", 404);

      const { data: agentProfile, error: profileError } =
        await resolveActiveAgentProfile(
          supabase,
          req.organization.id,
          req.user.id
        );
      if (profileError) { next(profileError); return; }
      if (!agentProfile) {
        return sendError(
          res,
          "ACTIVE_AGENT_PROFILE_NOT_FOUND",
          "No active agent profile exists for this organization.",
          409
        );
      }

      const { data: task, error: taskError } = await supabase
        .from("case_tasks")
        .insert({
          org_id: req.organization.id,
          case_id: recoveryCase.id,
          assigned_to_agent_profile_id: agentProfile.id,
          created_by_user_id: req.user.id,
          task_title: "Agent follow-up",
          task_description: description,
          task_type: "FOLLOW_UP",
          priority: "MEDIUM",
          task_status: "PENDING",
          due_at: new Date(dueAt).toISOString(),
        })
        .select("id, task_title, task_description, task_type, priority, task_status, due_at, completed_at, completion_notes, created_at, updated_at")
        .single();
      if (taskError) { next(taskError); return; }
      return sendSuccess(res, task, "Follow-up scheduled successfully.", 201);
    } catch (error) {
      next(error);
    }
  }
);

export default router;
