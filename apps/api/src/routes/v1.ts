import { Router } from "express";
import healthRouter from "./health.js";
import recoveryCasesRouter from "./recoveryCases.js";

const router = Router();

// Health route
router.use("/health", healthRouter);

// Recovery cases route
router.use("/recovery-cases", recoveryCasesRouter);

export default router;