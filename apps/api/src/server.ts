import "dotenv/config";

import express, { type ErrorRequestHandler } from "express";
import cors from "cors";
import helmet from "helmet";


import { requestIdMiddleware } from "./middleware/requestID.js";
import { requestLogger } from "./middleware/requestLogger.js";
import { apiRateLimiter } from "./middleware/rateLimit.js";
import { compressionMiddleware } from "./middleware/compression.js";

import { logger } from "./lib/logger.js";

import v1Router from "./routes/v1.js";
const app = express();

const PORT = Number(process.env.PORT ?? 4000);

const allowedOrigins = (
  process.env.CORS_ORIGIN ?? "http://localhost:5173"
)
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);


// 1. Assign a unique ID to every request
app.use(requestIdMiddleware);

// 2. Security headers
app.use(helmet());

// 3. CORS
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
      } else {
        callback(null, false);
      }
    },
    credentials: true,
  })
);

// 4. Response compression
app.use(compressionMiddleware);

// 5. Parse JSON requests
app.use(express.json({ limit: "1mb" }));

// 6. Request logging
app.use(requestLogger);

// 7. Rate limiting
app.use("/api", apiRateLimiter);

// API routes
app.use("/api/v1", v1Router);

// Handle unknown routes
app.use((_req, res) => {
  res.status(404).json({
    success: false,
    error: {
      code: "ROUTE_NOT_FOUND",
      message: "The requested API route does not exist.",
    },
  });
});

// Central error handler

const errorHandler: ErrorRequestHandler = (
  error,
  req,
  res,
  _next
) => {
  const errorName =
    error instanceof Error ? error.name : "UnknownError";

  const isErrorObject =
  typeof error === "object" && error !== null;

const isMalformedJson =
  error instanceof SyntaxError &&
  isErrorObject &&
  "type" in error &&
  error.type === "entity.parse.failed";

const isPayloadTooLarge =
  isErrorObject &&
  "type" in error &&
  error.type === "entity.too.large";

  const statusCode = isMalformedJson
  ? 400
  : isPayloadTooLarge
    ? 413
    : 500;

const errorCode = isMalformedJson
  ? "INVALID_JSON"
  : isPayloadTooLarge
    ? "PAYLOAD_TOO_LARGE"
    : "INTERNAL_SERVER_ERROR";

const message = isMalformedJson
  ? "The request body contains invalid JSON."
  : isPayloadTooLarge
    ? "The request body exceeds the allowed size of 1 MB."
    : "An unexpected server error occurred.";

 // Log safe metadata in all environments
logger.error(
  {
    requestId: req.requestId,
    errorName,
    statusCode,
  },
  "API request failed"
);

// Development-only diagnostics
if (process.env.NODE_ENV !== "production") {
  const diagnostic =
    typeof error === "object" && error !== null
      ? error as Record<string, unknown>
      : {};

  logger.error(
    {
      requestId: req.requestId,
      errorMessage:
        error instanceof Error
          ? error.message
          : diagnostic.message,
      errorCode: diagnostic.code,
      errorDetails: diagnostic.details,
      errorHint: diagnostic.hint,
    },
    "Development error details"
  );
}
  if (res.headersSent) {
    return;
  }

  res.status(statusCode).json({
    success: false,
    error: {
      code: errorCode,
      message,
    },
  });
};

app.use(errorHandler);
// Start the server
app.listen(PORT, () => {
  logger.info({ port: PORT }, "RecoverIQ API started");
});