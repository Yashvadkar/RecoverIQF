"use client";

import "./primitives.css";
import * as React from "react";
import { motion, useReducedMotion } from "motion/react";
import { formatINR, formatPercent } from "@/lib/format";

const EASE_OUT: [number, number, number, number] = [0.16, 1, 0.3, 1];

export interface FadeInProps {
  children: React.ReactNode;
  delayMs?: number;
  durationMs?: number;
  yOffset?: number;
  className?: string;
}

/**
 * Subtle transform + opacity entrance (150Ã¢â‚¬â€œ300ms, ease-out).
 */
export function FadeIn({
  children,
  delayMs = 0,
  durationMs = 200,
  yOffset = 6,
  className,
}: FadeInProps) {
  const prefersReduced = useReducedMotion();

  if (prefersReduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: yOffset }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: Math.min(Math.max(durationMs, 150), 300) / 1000,
        delay: delayMs / 1000,
        ease: EASE_OUT,
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export interface StaggerProps {
  children: React.ReactNode;
  stepMs?: number;
  maxItems?: number;
  className?: string;
}

/**
 * Staggers direct children up to `maxItems` (capped at 12 per visual rules).
 */
export function Stagger({
  children,
  stepMs = 30,
  maxItems = 12,
  className,
}: StaggerProps) {
  const cap = Math.min(maxItems, 12);
  return (
    <div className={className}>
      {React.Children.toArray(children).map((child, idx) =>
        idx >= cap ? <React.Fragment key={idx}>{child}</React.Fragment> :
        <div className="iq-stagger" key={idx} style={{animationDelay:idx*stepMs+"ms"}}>
          {child}
        </div>
      )}
    </div>
  );
}

export interface PageTransitionProps {
  children: React.ReactNode;
  className?: string;
}

export function PageTransition({ children, className }: PageTransitionProps) {
  return (
    <FadeIn durationMs={180} yOffset={4} className={className}>
      {children}
    </FadeIn>
  );
}

export interface CountUpProps {
  value: number;
  format?: "number" | "inr" | "percent";
  durationMs?: number;
  className?: string;
}

/** Roll decorative digits while exposing the final value once to screen readers. */
export function RollingValue({text,durationMs=510}:{text:string;durationMs?:number}) {
  return <span className="inline-block whitespace-nowrap tabular-nums">
    <span className="sr-only">{text}</span>
    <span aria-hidden="true" key={text}>
      {Array.from(text,(char,i)=> /[0-9]/.test(char) ?
        <span className="inline-block overflow-hidden align-bottom" style={{height:"1.25em",lineHeight:"1.25em"}} key={i}>
          <span className="iq-digit block" style={{animationDuration:durationMs+"ms",animationDelay:Math.min(9,i)*19+"ms"}}>
            {[0,1,2,3].map(n=><span className="block" key={n}>{(+char-n+10)%10}</span>)}
          </span>
        </span>:char)}
    </span>
  </span>;
}

export function CountUp({value,format="number",durationMs,className}:CountUpProps) {
  const text=format==="inr"?formatINR(value):format==="percent"?formatPercent(value):String(Math.round(value));
  return <span className={className}><RollingValue text={text} durationMs={durationMs}/></span>;
}
