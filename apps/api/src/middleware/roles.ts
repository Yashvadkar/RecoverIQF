
import type { Request, Response, NextFunction } from "express";
import type { UserRole } from "@recoveriq/shared-types";

export function requireRoles(...allowedRoles: UserRole[]) {
  return (
    req: Request,
    res: Response,
    next: NextFunction
  ): void => {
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

    if (!allowedRoles.includes(req.organization.role)) {
      res.status(403).json({
        success: false,
        error: {
          code: "ROLE_ACCESS_DENIED",
          message: "You do not have permission to access this resource.",
        },
      });
      return;
    }

    next();
  };
}
