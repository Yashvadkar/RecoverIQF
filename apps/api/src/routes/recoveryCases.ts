import { Router } from "express";
import { authenticateToken } from "../middleware/auth.js";
import { requireOrganization } from "../middleware/organization.js";
import { requireRoles } from "../middleware/roles.js";
import { createSupabaseUserClient } from "../lib/supabaseUser.js";
import { sendSuccess, sendError } from "../utils/apiResponse.js";

const router = Router();

// GET /recovery-cases
router.get(
  "/",
  authenticateToken,
  requireOrganization,
  requireRoles("AGENT", "L1_MANAGER", "L2_MANAGER"),
  async (req, res, next) => {
    try {
      if (!req.user || !req.organization) {
        return sendError(
          res,
          "AUTHENTICATION_REQUIRED",
          "Authentication and organization access are required.",
          401
        );
      }

      // Pagination parameters
      const pageParam = req.query.page;
      const limitParam = req.query.limit;

      const page = pageParam === undefined ? 1 : Number(pageParam);
      const limit = limitParam === undefined ? 20 : Number(limitParam);

      if (
        !Number.isInteger(page) ||
        page < 1 ||
        !Number.isInteger(limit) ||
        limit < 1 ||
        limit > 100
      ) {
        return sendError(
          res,
          "INVALID_PAGINATION",
          "Page must be positive and limit must be between 1 and 100.",
          400
        );
      }

      const offset = (page - 1) * limit;

      // Create a Supabase client scoped to the authenticated user.
      const supabase = createSupabaseUserClient(req.user.accessToken);

      // Fetch only the fields needed for the case list.
      // RLS policies remain active because we use the user's JWT.
      const { data, error, count } = await supabase
        .from("recovery_cases")
        .select(
          "id, case_ref, dpd, missed_emi_count, overdue_amount, status, opened_at, updated_at",
          { count: "exact" }
        )
        .eq("org_id", req.organization.id)
        .order("dpd", { ascending: false })
        .range(offset, offset + limit - 1);

      if (error) {
        next(error);
        return;
      }

      return sendSuccess(
        res,
        {
          cases: data ?? [],
          pagination: {
            page,
            limit,
            total: count ?? 0,
            totalPages: Math.ceil((count ?? 0) / limit),
          },
        },
        "Recovery cases retrieved successfully."
      );
    } catch (error) {
      next(error);
    }
  }
);

export default router;