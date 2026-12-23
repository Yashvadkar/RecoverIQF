"use client";

import { useEffect, useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useRealtimeTable } from "@/hooks/use-realtime-table";
import { useDemo } from "@/features/borrower/components/use-demo";
import { formatINR, formatDateTimeIST } from "@/lib/format";

const labels:Record<string,string> = {
  payment_confirmed: "Payment confirmed", promise_created: "Promise to pay",
  assistance_requested: "Support requested", dispute_raised: "Dispute raised",
  assistance_updated:"Support updated", borrower_hardship_submitted:"Hardship request",
};
export function BorrowerUpdates({demo}:{demo:boolean}) {
  const {data,offline}=useDemo(demo && process.env.NODE_ENV==="development");
  const last=useRef<string | undefined>(undefined);
  const router=useRouter();
  const [recent,setRecent]=useState<string[]>([]);
  const [signal,wake]=useState(0);
  useRealtimeTable({table:"case_events",event:"INSERT",onChange:()=>wake(n=>n+1)});
  useRealtimeTable({table:"cases",onChange:()=>wake(n=>n+1)});
  useRealtimeTable({table:"payments",onChange:()=>wake(n=>n+1)});
  useEffect(()=>{
    const client=createClient();
    let stopped=false;
    let timer:ReturnType<typeof setTimeout>;
    async function update() {
      const {data:rows}=await client.from("case_events").select("id,event_type,created_at,case_id")
        .in("event_type", Object.keys(labels)).order("created_at",{ascending:false}).limit(5);
      if (stopped) return;
      if (rows) {
        setRecent(rows.map(row=>labels[row.event_type]+" · "+row.case_id.slice(0,8)+" · "+formatDateTimeIST(row.created_at)));
        const latest=rows[0]?.id ?? "";
        if (last.current!==undefined && last.current!==latest) router.refresh();
        last.current=latest;
      }
      timer=setTimeout(update,8000);
    }
    void update();
    return ()=>{stopped=true;clearTimeout(timer);};
  },[router,signal]);
  if (!data && !recent.length) return null;
  return <section aria-label="Borrower updates" className="mb-5 rounded-2xl border border-border bg-card px-5 py-4 text-sm">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <strong>Borrower activity</strong>
      {data && <span className="rounded-full bg-muted px-3 py-1 text-xs">Demo •••• 9038 · {offline?"Reconnecting":formatINR(data.due)+" remaining"}</span>}
    </div>
    <div aria-live="polite">
      {recent[0] && <p className="mt-2">{recent[0]}</p>}
      {data?.entries.slice(0,1).map(e=><p className="mt-2 font-medium text-primary" key={e.id}>Demo · {e.kind} · {e.amount?formatINR(e.amount)+" · ":""}{e.detail} · {formatDateTimeIST(e.at)}</p>)}
    </div>
    <details className="mt-2 text-muted-foreground">
      <summary className="cursor-pointer">Recent updates</summary>
      {data?.entries.slice(1,10).map(e=><p className="mt-2" key={e.id}>Demo · {e.kind} · {e.amount?formatINR(e.amount)+" · ":""}{e.detail} · {formatDateTimeIST(e.at)}</p>)}
      {recent.slice(1).map((item,i)=><p key={i} className="mt-2">{item}</p>)}
    </details>
  </section>;
}
