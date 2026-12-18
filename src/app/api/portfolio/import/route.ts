import { z } from "zod";
import { authenticateRequest, sameOrigin } from "@/lib/api-auth";
import { commitImport, previewImport } from "@/lib/portfolio/import";
import { MAX_CHARS } from "@/lib/portfolio/parse";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const bodySchema = z.object({
  csv: z.string().max(MAX_CHARS + 10),
  mode: z.enum(["preview", "commit"]),
  skipInvalid: z.boolean().optional(),
  filename: z.string().max(120).optional(),
});
const json = (b: object, status = 200) => Response.json(b, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(request: Request) {
  if (!sameOrigin(request)) return json({ error: "forbidden_origin" }, 403);
  const user = await authenticateRequest(request);
  if (!user) return json({ error: "unauthorized" }, 401);
  if (user.role !== "l1_manager" && user.role !== "executive") return json({ error: "forbidden" }, 403);
  if (!(request.headers.get("content-type") ?? "").includes("application/json")) return json({ error: "unsupported_type" }, 415);
  if (Number(request.headers.get("content-length") ?? 0) > 2_000_000) return json({ error: "too_large" }, 413);

  let parsed;
  try {
    parsed = bodySchema.safeParse(await request.json());
  } catch {
    return json({ error: "invalid_json" }, 400);
  }
  if (!parsed.success) return json({ error: "invalid_request" }, parsed.error.issues.some((i) => i.code === "too_big") ? 413 : 400);

  try {
    const result = parsed.data.mode === "preview"
      ? await previewImport(parsed.data.csv, user)
      : await commitImport(parsed.data.csv, user, { skipInvalid: !!parsed.data.skipInvalid, filename: parsed.data.filename });
    return json(result, result.ok ? 200 : "fatal" in result ? 400 : 422);
  } catch (e) {
    console.error("portfolio import failed", e instanceof Error ? e.message : e);
    return json({ error: "import_failed" }, 500);
  }
}