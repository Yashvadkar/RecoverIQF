"use client";
import { RevealText } from "@/components/ui/reveal-text";
import Link from "next/link";
import { useState } from "react";
import { ArrowUpRight, CheckCircle2, Clock3, CalendarDays, CircleHelp, ShieldCheck, Landmark, Wallet, FileQuestion } from "lucide-react";
import { VaultLogo } from "@/components/ui/vault-logo";
import { formatINR, formatDateIST, formatDateTimeIST, getDayKeyIST } from "@/lib/format";
import { endpoint, useDemo } from "./use-demo";
import { AccountGuide } from "./account-guide";
import { BorrowerFields } from "./borrower-fields";
import s from "./workspace.module.css";

const options = [
  ["Payment","Make a payment", Wallet],
  ["Promise","Promise to pay",CalendarDays],
  ["Hardship","Financial hardship",CircleHelp],
  ["Dispute","Raise a dispute",FileQuestion],
] as const;
const reasons = {Hardship:["Salary delay","Medical expenses","Reduced income"], Dispute:["Payment missing","Incorrect balance","Account not recognised"]};
type Kind = typeof options[number][0];

export function AccountWorkspace({resolve=false}:{resolve?:boolean}) {
  const {data,setData,offline}=useDemo();
  const [today]=useState(()=>getDayKeyIST(Date.now()));
  const [kind,choose]=useState<Kind>("Payment");
  const [value,setValue]=useState<string>();
  const [date,setDate]=useState("");
  const [reason,setReason]=useState("");
  const [review,setReview]=useState("");
  const [notice,notify]=useState("");
  const [busy,setBusy]=useState(false);
  const [receipt,showReceipt]=useState("");
  if (!data) return <div role="status" className={s.loading}>
    <VaultLogo /><p>{offline?"Demo service unavailable. Reconnecting…":"Loading account…"}</p>
    {!offline && <div aria-hidden="true" />}
  </div>;
  const {due,entries,version}=data;
  const money=kind==="Payment"||kind==="Promise";
  const amount=Number(value ?? due);
  const detail=kind==="Promise"?date:reason;
  const existing=kind!=="Payment" && entries.find(e=>e.kind===kind);
  const paid=12000-due;
  const changed = !!review && review !== version;
  const history=[...entries,{id:"9038-01",kind:"Payment",at:"2026-12-16T11:30:00+05:30",amount:2800,detail:"Simulated UPI"}];

  const status=entries.find(e=>e.kind==="Promise");
  const fulfilled=status && entries.slice(0,entries.indexOf(status)).reduce((sum,item)=>sum+(item.kind==="Payment"?item.amount:0),0)>=status.amount;
  async function resetDemo() {
    if (busy || !window.confirm("Restart the shared demo for all viewers? This archives the simulated activity and restores the initial balance.")) return;
    setBusy(true);
    try {
      const res=await fetch(endpoint,{method:"POST",headers:{"content-type":"application/json","x-riq-demo":"1"},body:JSON.stringify({kind:"Reset",version})});
      if (!res.ok) throw Error();
      setData(await res.json());
      choose("Payment");setValue(undefined);setDate("");setReview("");setReason("");showReceipt("");
      notify("Demo restarted.");
    } catch { notify("Could not restart. Check the account and retry."); }
    finally { setBusy(false); }
  }
  async function submit(e:React.FormEvent) {
    e.preventDefault();
    if (busy || offline || changed) return;
    if (!review) {if(money) setValue(String(amount)); setReview(version); notify(""); return;}
    setBusy(true);
    try {
      const res=await fetch(endpoint,{method:"POST",headers:{"content-type":"application/json","x-riq-demo":"1"},body:JSON.stringify({kind,amount,detail,version:review})});
      const result=await res.json();
      if (!res.ok) {notify(result.error || "Please try again."); return;}
      setData(result);
      notify(kind==="Payment" ? "Demo payment recorded. No money moved." : kind+" recorded in the demo.");
      setValue(undefined);
    } catch {notify("Could not confirm. Check activity before retrying.");}
    finally {setReview("");setBusy(false);}
  }
  return <div className={s.page}>
    <header><VaultLogo/><nav><Link aria-current={!resolve?"page":undefined} href="/p/demo">Overview</Link><Link aria-current={resolve?"page":undefined} href="/p/demo/resolve">Self-cure</Link><a href="#activity">Activity</a></nav><small>Demo account</small></header>
    <main>
      <div className={s.title}><div><span>PERSONAL LOAN　 /　 •••• 9038</span>
        <h1><RevealText text={resolve ? "Resolve your balance" : "Account overview"} /></h1></div>
        <p><ShieldCheck size={16}/> {offline?"Reconnecting…":"Shared demo · No real payments"}</p></div>
      <AccountGuide />
      <div className={s.grid} data-resolve={resolve}>
        <section className={s.hero}>
          <div><Landmark size={21}/> Sample Finance <small>{due?"Payment due":"Settled"}</small></div>
          <p>Remaining overdue</p><strong>{formatINR(due)}</strong>
          <div className={s.track} role="progressbar" aria-label="Amount paid in rupees" aria-valuenow={paid} aria-valuemax={12000}><i style={{width:paid/120+"%"}}/></div>
          <div>{formatINR(paid)} paid <span>of ₹12,000</span></div>
          <dl><div><dt>Monthly EMI</dt><dd>₹6,000</dd></div><div><dt>Missed EMIs</dt><dd>2</dd></div><div><dt>Overdue since</dt><dd>07 Nov 2026</dd></div></dl>
        </section>
        <section className={s.actions}>
          <h2><RevealText tone="plain" text={due
            ? resolve ? (review ? "Review your selection" : "Choose how to proceed") : "Payment & support"
            : "Payment complete"} /></h2>
          {resolve && due>0 && <p>{review?"Step 2 of 2":"Step 1 of 2"} · {({Payment:"Pay part or all of the outstanding amount.",Promise:"Choose a date and amount. No automatic debit.",Hardship:"Ask the support team to review your circumstances.",Dispute:"Flag an issue with this account for review."})[kind]}</p>}
          {due>0 && <>
            <div className={s.choices}>{options.map(([key,label,Icon])=><button key={key} disabled={busy} aria-pressed={kind===key} onClick={()=>{choose(key);setReview("");notify("");setReason("");setValue(undefined);}}><Icon size={17}/>{label}</button>)}</div>
            {existing?<p>{kind} already recorded · {existing.detail}</p>:<form onSubmit={submit} key={kind+review}>
              {review ? <><p>{options.find(o=>o[0]===kind)?.[1]} · {money?formatINR(amount):reason} {date&&kind==="Promise"?formatDateIST(date):""}</p><p>{kind==="Payment"?"This updates the shared demo balance only.":"Staff will see this request. No funds will be debited."}</p></> :
              <>
                {money && <BorrowerFields wholeRupees limit={due} today={today} amount={value ?? String(due)}
                  date={date} onAmount={setValue} onDate={setDate} showDate={kind==="Promise"} />}
                {!money && <label>Reason<select required value={reason} onChange={e=>setReason(e.target.value)}><option value="">Choose a reason</option>{reasons[kind].map(r=><option key={r}>{r}</option>)}</select></label>}
              </>}
              {changed && !busy ? <p role="alert">The account changed. Choose Edit and review the updated balance.</p> :
                kind==="Payment" && amount > 0 && amount <= due && Number.isInteger(amount) &&
                <dl className={s.breakdown}>
                  <div><dt>Due now</dt><dd>{formatINR(due)}</dd></div>
                  <div><dt>Demo payment</dt><dd>−{formatINR(amount)}</dd></div>
                  <div><dt>Balance after payment</dt><dd>{formatINR(due - amount)}</dd></div>
                </dl>}
              <div><button type="submit" disabled={busy||offline||changed} aria-busy={busy}>{busy?"Saving…":review?"Confirm demo "+kind.toLowerCase():"Review "+kind.toLowerCase()} <ArrowUpRight size={17}/></button>{review&&<button type="button" disabled={busy} onClick={()=>setReview("")}>Edit</button>}</div>
            </form>}
          </>}
          {notice && <p role="status">{notice}</p>}
          {status && !fulfilled && due>0 && kind!=="Promise" && <p>Promised {formatINR(status.amount)} for {formatDateIST(status.detail)}</p>}
        </section>
        <section className={s.history} id="activity"><h2>Account activity</h2>
          {history.map(e=><div className={s.row} key={e.id}>
            {e.kind==="Payment"?<CheckCircle2/>:<Clock3/>}
            <div><b>{e.kind==="Payment"?"Payment received":e.kind}</b><p>{formatDateTimeIST(e.at)} · {e.detail}</p></div>
            <div>{e.amount>0 && <b>{formatINR(e.amount)}</b>}
              {e.kind==="Payment"?<button aria-expanded={receipt===e.id} onClick={()=>showReceipt(receipt===e.id?"":e.id)}>{receipt===e.id?"Hide":"Receipt"}</button>:<p>{e.kind==="Promise"?(fulfilled?"Fulfilled":"Scheduled"):"Submitted"}</p>}</div>
            {receipt===e.id && <aside>Demo receipt · {e.id.slice(0,8)} · Account ending 9038 · {formatINR(e.amount)} · {formatDateTimeIST(e.at)}</aside>}
          </div>)}
          {entries.length>0 && <button className="mt-5 underline underline-offset-4" disabled={busy||offline} onClick={resetDemo}>Restart demo</button>}
        </section>
      </div>
    </main>
  </div>;
}
