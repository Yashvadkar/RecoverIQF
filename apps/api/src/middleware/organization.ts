
import type { Request, Response, NextFunction } from "express";
import { createSupabaseUserClient } from "../lib/supabaseUser.js";
import type { UserRole } from "@recoveriq/shared-types";

export interface OrganizationContext {
  id: string;
  role: UserRole;
  membershipId: string;
}

declare global {
  namespace Express {
    interface Request {
      organization?: OrganizationContext;
    }
  }
}

const VALID_ROLES: UserRole[] = [
  "AGENT",
  "L2_MANAGER",
  "L1_MANAGER",
  "EXECUTIVE",
];

export async function requireOrganization(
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

  const orgId = req.header("X-Organization-Id");

  if (!orgId) {
    res.status(400).json({
      success: false,
      error: {
        code: "ORGANIZATION_ID_REQUIRED",
        message: "An organization must be selected.",
      },
    });
    return;
  }

  try {
    const supabase = createSupabaseUserClient(req.user.accessToken);

    // Verify the user's profile is active.
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("status")
      .eq("id", req.user.id)
      .maybeSingle();

    if (profileError) {
      next(profileError);
      return;
    }

    if (!profile || profile.status !== "ACTIVE") {
      res.status(403).json({
        success: false,
        error: {
          code: "PROFILE_INACTIVE",
          message: "Your account is not active.",
        },
      });
      return;
    }

    // Verify the requested organization is active.
    const { data: organization, error: organizationError } =
      await supabase
      .from("organisations")
      .select("id, status")
      .eq("id", orgId)
      .maybeSingle();

    if (organizationError) {
      next(organizationError);
      return;
    }

    if (!organization || organization.status !== "ACTIVE") {
      res.status(403).json({
        success: false,
        error: {
          code: "ORGANIZATION_INACTIVE",
          message: "This organization is unavailable.",
        },
      });
      return;
    }

    // Verify active membership for THIS user and THIS organization.
    const { data: membership, error: membershipError } =
      await supabase
      .from("org_members")
      .select("id, role, status")
      .eq("org_id", orgId)
      .eq("user_id", req.user.id)
      .maybeSingle();

    if (membershipError) {
      next(membershipError);
      return;
    }

    if (!membership || membership.status !== "ACTIVE") {
      res.status(403).json({
        success: false,
        error: {
          code: "ORGANIZATION_ACCESS_DENIED",
          message: "You do not have active access to this organization.",
        },
      });
      return;
    }

    if (!VALID_ROLES.includes(membership.role as UserRole)) {
      res.status(403).json({
        success: false,
        error: {
          code: "INVALID_ORGANIZATION_ROLE",
          message: "Your organization role is not permitted.",
        },
      });
      return;
    }

    req.organization = {
      id: organization.id,
      role: membership.role as UserRole,
      membershipId: membership.id,
    };

    next();
  } catch (error) {
    next(error);
  }
}