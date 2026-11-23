import { Router } from "express";
import type { ApiResponse } from "@recoveriq/shared-types";

const router = Router();

interface HealthData {
  status: string;
  service: string;
  timestamp: string;
}

router.get("/", (_req, res) => {
  const response: ApiResponse<HealthData> = {
    success: true,
    data: {
      status: "healthy",
      service: "RecoverIQ API",
      timestamp: new Date().toISOString(),
    },
    message: "RecoverIQ backend is running successfully.",
  };

  res.status(200).json(response);
});

export default router;