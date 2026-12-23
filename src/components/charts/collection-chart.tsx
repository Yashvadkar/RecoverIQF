"use client";

import { useId, useRef, useState } from "react";
import { Download, Expand, X } from "lucide-react";
import { CountUp } from "@/components/motion/primitives";
import { formatINR } from "@/lib/format";
import { history, type Day, type Interval } from "./collection-history";
import "./collection-chart.css";

const dates = new Intl.DateTimeFormat("en-GB",{day:"numeric",month:"short",timeZone:"UTC"});
const compact = new Intl.NumberFormat("en-IN",{notation:"compact",maximumFractionDigits:1});
const label = (date:string) => dates.format(new Date(date));
const intervals:Interval[] = ["Daily","Weekly","Monthly"];

export function CollectionChart({rows,today,scope}:{rows:Day[];today:string;scope:string}){
  const [interval,setInterval] = useState<Interval>("Daily");
  const [index,inspect] = useState<number|null>(null);
  const [metric,setMetric] = useState<"amount"|"payments">("amount");
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [current,previous] = history(rows,today,interval);
  const money = metric==="amount";
  const format = (v:number)=>money?formatINR(v):v.toLocaleString("en-IN");
  const sum = (series:typeof current)=>series.reduce((n,d)=>n+d[metric],0);
  const total=sum(current), prior=sum(previous);
  const delta = prior ? (total-prior)/prior*100 : null;
  const top = Math.ceil(Math.max(2,...current.concat(previous).map(d=>d[metric]))/2)*2;
  const last=current.length-1;
  const x=(i:number)=>i/last*600;
  const y=(v:number)=>164-v/top*150;
  const path=(series:typeof current)=>series.map((d,i)=>(i?"L":"M")+x(i)+" "+y(d[metric])).join(" ");
  const short = (date:string)=>interval==="Monthly"?date.slice(0,7):label(date);
  const range = (d:typeof current[number])=>d.start===d.finish?label(d.start):label(d.start)+" – "+label(d.finish);
  const csv = ["period,start_ist,end_ist,amount_inr,payments",...[current,previous].flatMap((series,i)=>
    series.map(d=>[i?"previous":"current",d.start,d.finish,d.amount.toFixed(2),d.payments].join(",")))].join("\r\n");

  function renderChart(large:boolean){
    const gradient=id+(large?"full":"small");
    return <section className="iq-history" aria-label="Collections history">
      <header>
        <div><h2>Collections</h2><small>{scope} · Confirmed payments · IST</small></div>
        <div className="iq-actions">
          <a download={"collections-"+interval+"-"+today+".csv"} href={"data:text/csv;charset=utf-8,"+encodeURIComponent(csv)} aria-label="Download collections CSV"><Download size={16}/> CSV</a>
          <button aria-label={large?"Close chart":"Expand chart"} onClick={()=>{inspect(null);if(large)dialog.current?.close();else dialog.current?.showModal()}}>
            {large?<X size={18}/>:<Expand size={17}/>}
          </button>
        </div>
      </header>
      <div className="iq-controls">
        <div>{intervals.map(t=><button key={t} aria-pressed={t===interval} onClick={()=>{inspect(null);setInterval(t)}}>{t}</button>)}</div>
        <button onClick={()=>setMetric(money?"payments":"amount")} aria-label={money?"Show payment count":"Show collection amount"}>{money?"₹ Amount ⇄":"Payments ⇄"}</button>
      </div>
      <div className="iq-total"><CountUp value={total} format={money?"inr":"number"}/>
        <small>{delta===null?"No prior collections":(delta>0?"+":"")+delta.toFixed(1)+"% vs previous"}</small>
      </div>
      <div className="iq-key">
        <span>{label(current[0].start)} – {label(today)}</span>
        <span>{label(previous[0].start)} – {label(previous[last].finish)} · {format(prior)}</span>
      </div>
      <div className="iq-plot" key={interval+metric}>
        {[top,top/2,0].map((v,i)=><small key={i} style={{top:y(v)/1.8+"%"}}>{money?"₹":""}{compact.format(v)}</small>)}
        <div className="iq-track" role="slider" tabIndex={0} aria-label="Explore collection periods"
          aria-valuemin={1} aria-valuemax={last+1} aria-valuenow={(index??last)+1}
          aria-valuetext={range(current[index??last])+" "+format(current[index??last][metric])+", previous "+format(previous[index??last][metric])}
          onPointerMove={e=>{const r=e.currentTarget.getBoundingClientRect();inspect(Math.min(last,Math.max(0,Math.round(last*(e.clientX-r.left)/r.width))))}}
          onPointerDown={e=>{const r=e.currentTarget.getBoundingClientRect();inspect(Math.min(last,Math.max(0,Math.round(last*(e.clientX-r.left)/r.width))))}}
          onPointerLeave={e=>{if(e.pointerType==="mouse")inspect(null)}}
          onBlur={()=>inspect(null)}
          onKeyDown={e=>{
            const i=index??last;
            const keys:Record<string,number>={ArrowRight:i+1,ArrowUp:i+1,ArrowDown:i-1,ArrowLeft:i-1,Home:0,End:last};
            if(Object.hasOwn(keys,e.key)){e.preventDefault();inspect(Math.min(last,Math.max(0,keys[e.key])))}
          }}>
          <svg viewBox="0 0 600 180" preserveAspectRatio="none" aria-hidden="true">
            <defs><linearGradient id={gradient} x2="0" y2="1"><stop stopColor="#4aaf9c" stopOpacity=".32"/><stop offset="1" stopColor="#4aaf9c" stopOpacity=".015"/></linearGradient></defs>
            <path d="M0 14H600M0 89H600M0 164H600" stroke="#dde5df"/>
            <path d={path(current)+"L600 164H0Z"} fill={"url(#"+gradient+")"}/>
            <path d={path(previous)} stroke="#a47c2c" strokeWidth="2" strokeDasharray="5 5"/>
            <path className="iq-draw" d={path(current)} stroke="#12655e" strokeWidth="3"/>
            {index!==null&&<path d={"M"+x(index)+" 0V164M0 "+y(current[index][metric])+"H600"} stroke="#245550" strokeDasharray="3 4"/>}
          </svg>
          {index!==null&&<>
            <i style={{left:index/last*100+"%",top:y(current[index][metric])/1.8+"%"}}/>
            <output style={index>last/2?{left:0}:{right:0}}>
              {range(current[index])} <b>{format(current[index][metric])}</b>
              {range(previous[index])} <b>{format(previous[index][metric])}</b>
            </output>
          </>}
          <div className="iq-axis">{[0,Math.floor(last/2),last].map(i=><span key={i}>{short(current[i].start)}</span>)}</div>
        </div>
      </div>
      <small>{interval==="Monthly"?"Six months including this partial month · Prior six full months":interval==="Weekly"?"Eight 7-day periods ending today":"14 days ending today"} · {today}</small>
    </section>;
  }
  return <>
    {renderChart(false)}
    <dialog aria-label="Expanded collections" className="iq-full" ref={dialog} onClose={()=>inspect(null)}>{renderChart(true)}</dialog>
  </>;
}
