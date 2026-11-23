import pino from "pino";

export const logger = pino({
  level: process.env.LOG_LEVEL || "info",

  redact: {
    paths: [
      "req.headers.authorization",
      "req.headers.cookie",
      "*.accessToken",
      "*.refreshToken",
      "*.password",
      "*.phone",
      "*.email",
      "*.paymentDetails",
      "*.bankAccount",
      "*.cardNumber",
      "*.cvv",
    ],
    censor: "[REDACTED]",
  },

  base: {
    service: "recoveriq-api",
  },

  timestamp: pino.stdTimeFunctions.isoTime,
});