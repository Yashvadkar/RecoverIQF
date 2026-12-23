import { createClient } from "@/lib/supabase/server";
import { getDayKeyIST } from "@/lib/format";
import { CollectionChart } from "./collection-chart";

async function readHistory() {
  const today = getDayKeyIST(Date.now());
  const start = new Date(today+"T00:00:00Z");
  start.setUTCMonth(start.getUTCMonth()-11,1);
  const db = await createClient();
  const {data,error} = await db.from("collections_by_day").select("day,amount,payments")
    .gte("day",start.toISOString().slice(0,10)).lte("day",today);
  return {today,data,error};
}

export async function Collections({ scope }: { scope: string }) {
  const {today,data,error} = await readHistory();
  if(error || !data) return <p role="status">Collections history is unavailable. Refresh to retry.</p>;
  return <CollectionChart scope={scope} rows={data} today={today}/>;
}
