"use client";

import { useEffect, useRef, useState } from "react";
import { Map, type GeoJSONSource } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import type { Polygon, MultiPolygon, FeatureCollection } from "geojson";
import data from "./india-demo.json";

// Simplified DataMeet state boundaries. All branch locations and metrics are synthetic.
const colors = ["#b6ded3", "#70baab", "#31867f", "#114e50"];
const regions = data.map(({name, route, geometry}, i) => {
  const rate = 46 + i * 17 % 44;
  const due = (18 + i * 13 % 79) * 100000;
  return {name, route, geometry: geometry as Polygon | MultiPolygon, rate, due,
    color: colors[Math.floor((rate - 46) / 11)], collected: due * rate / 100,
    positive: 42 + i * 23 % 45, branch: "BR-" + (101 + i)};
});
type Region = typeof regions[number];
const states: FeatureCollection = {type:"FeatureCollection", features: regions.map(({geometry,name,color}) =>
  ({type:"Feature", geometry, properties:{name,color}}))};
const branches: FeatureCollection = {type:"FeatureCollection", features: regions.map(({route,name}) =>
  ({type:"Feature", geometry:{type:"Point",coordinates:route[0]}, properties:{name}}))};
const inr = (v:number) => "₹" + v.toLocaleString("en-IN");

function VectorMap({active, choose, focus}: {active: Region; choose:(r:Region)=>void; focus:number}) {
  const container = useRef<HTMLDivElement>(null);
  const [map, ready] = useState<Map>();
  const [fallback, fail] = useState(false);
  useEffect(() => {
    if (!container.current || fallback) return;
    let m: Map;
    try {
      m = new Map({container:container.current, interactive:false, attributionControl:false,
        style:{version:8,sources:{
          regions:{type:"geojson",data:states,tolerance:0},
          branches:{type:"geojson",data:branches},
          route:{type:"geojson",data:{type:"FeatureCollection",features:[]}},
        },layers:[
          {id:"states",type:"fill",source:"regions",paint:{"fill-color":["get","color"]}},
          {id:"edges",type:"line",source:"regions",paint:{"line-color":"#fffdf7","line-width":1}},
          {id:"selected",type:"line",source:"regions",filter:["==","name",""],paint:{"line-color":"#9b7119","line-width":2.5}},
          {id:"trail",type:"line",source:"route",paint:{"line-color":"#ffda72","line-width":4}},
          {id:"stops",type:"circle",source:"route",paint:{"circle-radius":5,"circle-color":"#ffda72","circle-stroke-color":"#103739","circle-stroke-width":1.5}},
          {id:"branches",type:"circle",source:"branches",paint:{"circle-radius":3.5,"circle-color":"#103739","circle-stroke-color":"white","circle-stroke-width":1.2}},
        ]}});
    } catch { queueMicrotask(()=>fail(true)); return; }
    m.on("load",()=>ready(m));
    m.on("error",()=>fail(true));
    m.on("click", "states", e=>{
      const region = regions.find(r=>r.name===e.features?.[0].properties.name);
      if (region) choose(region);
    });
    m.getCanvas().style.cursor="pointer";
    return ()=> {m.remove()};
  },[choose,fallback]);

  useEffect(()=>{
    if (!map || fallback) return;
    const {name,route} = active;
    map.setFilter("selected",["==","name",name]);
    const fit = () => {
      map.resize();
      map.fitBounds(focus ? [route[0] as [number,number],route[4] as [number,number]] : [[67,6],[98,37.5]],
        {duration:0,padding:focus ? 50 : 12});
    };
    const observer = new ResizeObserver(fit);
    observer.observe(map.getContainer());
    fit();
    const source = map.getSource<GeoJSONSource>("route")!;
    let frame = 0;
    const start = performance.now();
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    function trace(now:number) {
      const progress = reduced ? 4 : Math.max(0,Math.min(4,(now-start)/430));
      const i = Math.min(3,Math.floor(progress));
      const point = route[i].map((x,j)=>x+(route[i+1][j]-x)*(progress-i));
      const path = [...route.slice(0,i+1),point];
      source.setData({type:"FeatureCollection",features:[
        {type:"Feature",properties:{},geometry:{type:"LineString",coordinates:path}},
        {type:"Feature",properties:{},geometry:{type:"MultiPoint",coordinates:focus?path.slice(1):[]}},
      ]});
      if (progress<4) frame=requestAnimationFrame(trace);
    }
    trace(start);
    return ()=>{observer.disconnect();cancelAnimationFrame(frame)};
  },[map,active,focus,fallback]);

  if (!fallback) return <div ref={container} className="h-full w-full" />;
  const [[x,y],,,,[end]] = active.route;
  const width = (end-x)*1.6;
  return <svg aria-label="Recovery by state" className="h-full w-full"
    viewBox={focus ? [x-width*.2,-y-width*.9,width,width].join(" ") : "66 -38 34 33"}>
    {regions.map(r=>{
      const polygons = r.geometry.type==="Polygon" ? [r.geometry.coordinates] : r.geometry.coordinates;
      return <path key={r.name} fill={r.color} stroke={r===active?"#aa7c21":"white"}
        strokeWidth={r===active?2:1} vectorEffect="non-scaling-stroke" className="cursor-pointer"
        onClick={()=>choose(r)} d={polygons.map(poly=>poly.map(ring=>"M"+ring.map(([a,b])=>a+","+(-b)).join("L")+"Z").join("")).join("")}/>;
    })}
    <polyline key={active.name+focus} points={active.route.map(([a,b])=>a+","+(-b)).join(" ")}
      stroke="#ffda72" strokeWidth="4" vectorEffect="non-scaling-stroke" fill="none">
      {focus>0 && !matchMedia("(prefers-reduced-motion: reduce)").matches &&
        <animate attributeName="stroke-dasharray" from={"0 "+width*2} to={width*2+" 0"} dur="1.6s"/>}
    </polyline>
    {regions.map(r=><circle key={r.name} cx={r.route[0][0]} cy={-r.route[0][1]} r={focus?width*.016:.26} fill="#103739" stroke="white" vectorEffect="non-scaling-stroke" onClick={()=>choose(r)}/>)}
  </svg>;
}

export default function Regions() {
  const [active,choose] = useState(regions.find(r=>r.name==="Maharashtra")!);
  const viewport = useRef<HTMLDivElement>(null);
  const [focus,zoom] = useState(0);
  return <div className="grid min-w-0 gap-4 px-4 pb-5 md:grid-cols-[1.2fr_1fr]">
    <div className="min-w-0">
      <div ref={viewport} className="scroll-mt-20 h-80 overflow-hidden rounded-xl bg-[#f4f4ed] md:h-96">
        <VectorMap active={active} choose={choose} focus={focus}/>
      </div>
      <div className="my-2 flex items-center justify-center gap-2 text-xs">46%
        {colors.map(c=><span className="h-2 w-7 rounded" key={c} style={{background:c}}/>)} 89% recovered
      </div>
      <p className="text-center text-xs text-[#536966]">Simplified <a className="underline" href="https://github.com/datameet/maps/tree/master/States">DataMeet India boundaries</a> · <a className="underline" href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a></p>
    </div>
    <div className="min-w-0 self-center rounded-xl bg-[#103739] p-5 text-white">
      <label className="text-sm">Select a state or territory
        <select className="mt-2 w-full rounded-lg bg-white p-3 text-[#103739]" value={active.name}
          onChange={e=>choose(regions[e.target.selectedIndex])}>
          {regions.map(r=><option key={r.name}>{r.name}</option>)}
        </select>
      </label>
      <div aria-live="polite" className="my-5">
        <p className="text-3xl font-semibold text-[#fae09c]">{active.rate}% recovered</p>
        <p className="mt-1 text-sm">{inr(active.collected)} collected of {inr(active.due)}</p>
        <div className="my-4 h-2 rounded bg-white/20"><div className="h-full rounded bg-[#8de1cd] motion-safe:transition-all" style={{width:active.rate+"%"}}/></div>
        <p>Positive sentiment · {active.positive}%</p>
        <p className="mt-2 text-xs">Branch {active.branch} · Simulated field route</p>
      </div>
      <div className="flex flex-wrap gap-3 text-sm">
        <button className="rounded-full bg-[#fae09c] px-4 py-3 text-[#103739]" onClick={()=>{zoom(f=>f+1); viewport.current?.scrollIntoView({block:"nearest"})}}>{focus?"Replay route":"View field route"}</button>
        {!!focus && <button onClick={()=>zoom(0)}>All India</button>}
      </div>
    </div>
  </div>;
}
