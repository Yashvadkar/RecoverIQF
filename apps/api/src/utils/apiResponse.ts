
import type { Response } from "express";

export interface ApiSuccess<T> {
  success: true;
  data: T;
  message?: string;
}

export interface ApiError {
  success: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export function sendSuccess<T>(
  res: Response,
  data: T,
  message?: string,
  status = 200
): Response {
  const body: ApiSuccess<T> = {
    success: true,
    data,
    ...(message ? { message } : {}),
  };

  return res.status(status).json(body);
}

export function sendError(
  res: Response,
  code: string,
  message: string,
  status = 500,
  details?: unknown
): Response {
  const body: ApiError = {
    success: false,
    error: {
      code,
      message,
      ...(details !== undefined ? { details } : {}),
    },
  };

  return res.status(status).json(body);
}
