
import type { Request, Response, NextFunction } from "express";
import { createClient } from "@supabase/supabase-js";

export interface BranchContext {
  id: string;
  organizationId: string;
}

declare global {
  namespace Express {
    interface Request {
      branch?: BranchContext;
    }
  }
}

const supabaseUrl = process.env.SUPABASE_URL!;
const supabasePublishableKey = process.env.SUPABASE_PUBLISHABLE_KEY!;

if (!supabaseUrl || !supabasePublishableKey) {
  throw new Error(
    "Missing Supabase API environment variables for branch authorization."
  );
}

function isValidUUID(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    value
  );
}

export async function requireBranchAccess(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  if (!req.user) {
    res.status(401).json({
      success: false,
      error: {
        code: "AUTHENTICATION_REQUIRED",
        message: "Authentication is required.",
      },
    });
    return;
  }

  if (!req.organization) {
    res.status(403).json({
      success: false,
      error: {
        code: "ORGANIZATION_CONTEXT_REQUIRED",
        message: "Organization access must be verified first.",
      },
    });
    return;
  }

  const branchId = req.header("X-Branch-Id");

  if (!branchId || !isValidUUID(branchId)) {
    res.status(400).json({
      success: false,
      error: {
        code: "INVALID_BRANCH_ID",
        message: "A valid branch ID is required.",
      },
    });
    return;
  }

  try {
    const supabaseUser = createClient(
      supabaseUrl,
      supabasePublishableKey,
      {
        global: {
          headers: {
            Authorization: `Bearer ${req.user.accessToken}`,
          },
        },
        auth: {
          autoRefreshToken: false,
          persistSession: false,
          detectSessionInUrl: false,
        },
      }
    );

    const { data, error } = await supabaseUser.rpc(
      "recoveriq_has_branch_access",
      {
        p_org_id: req.organization.id,
        p_branch_id: branchId,
      }
    );

    if (error) {
      next(error);
      return;
    }

    if (data !== true) {
      res.status(403).json({
        success: false,
        error: {
          code: "BRANCH_ACCESS_DENIED",
          message: "You do not have access to this branch.",
        },
      });
      return;
    }

    req.branch = {
      id: branchId,
      organizationId: req.organization.id,
    };

    next();
  } catch (error) {
    next(error);
  }
}
