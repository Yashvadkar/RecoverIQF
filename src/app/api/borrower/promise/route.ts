import { type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { hashSession } from "@/lib/borrower/crypto";
import { json, limited, needsHeader, readJson, sessionFail, sessionToken } from "@/lib/borrower/http";

export async function POST(req: NextRequest) {
  if (!needsHeader(req)) return json({error:"bad_request"},400);
  const limit = await limited(req,"promise",12,600);
  if (limit) return limit;
  const token = sessionToken(req);
  if (!token) return json({error:"session_required"},401);
  const body = await readJson(req);
  if (typeof body?.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(body.date)
      || typeof body.amount !== "number" || !Number.isFinite(body.amount) || body.amount <= 0)
    return json({error:"invalid_promise"},400);
  const admin = createAdminClient();
  const {data,error} = await admin.rpc("portal_pay_context",{p_session_hash:hashSession(token)});
  if (error) return sessionFail(error);
  const context = data as unknown as {case_id:string;case_open:boolean};
  if (!context?.case_open) return json({error:"case_closed"},409);
  const result = await admin.rpc("record_borrower_action",{
    p_case:context.case_id,p_action:"schedule_ptp",p_date:body.date,p_amount:body.amount,
  });
  return result.error ? json({error:"promise_unavailable"},409) : json({ok:true});
}
