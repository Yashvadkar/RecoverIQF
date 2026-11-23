import compression from "compression";

export const compressionMiddleware = compression({
  threshold: 1024, // Compress responses larger than 1 KB
});