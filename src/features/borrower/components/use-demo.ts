"use client";
import { useEffect, useState } from "react";

export type Entry = { id:string; kind:string; amount:number; detail:string; at:string };
export type Ledger = { entries:Entry[]; due:number; version:string };
export const endpoint = "/api/borrower/demo";

export function useDemo(enabled = true) {
  const [data, setData] = useState<Ledger>();
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    async function sync() {
      try {
        const res = await fetch(endpoint,{cache:"no-store"});
        if (!res.ok) throw Error();
        const next: Ledger = await res.json();
        if (!stopped) { setData(old => old?.version === next.version ? old : next); setOffline(false); }
      } catch { if (!stopped) setOffline(true); }
      if (!stopped) timer = setTimeout(sync,1500);
    }
    void sync();
    return () => { stopped = true; clearTimeout(timer); };
  },[enabled]);
  return {data,setData,offline};
}
