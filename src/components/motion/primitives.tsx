"use client";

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
 * Subtle transform + opacity entrance (150–300ms, ease-out).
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
  const prefersReduced = useReducedMotion();
  const cap = Math.min(maxItems, 12);
  const items = React.Children.toArray(children);

  if (prefersReduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <div className={className}>
      {items.map((child, idx) => {
        if (idx >= cap) {
          return <React.Fragment key={idx}>{child}</React.Fragment>;
        }
        return (
          <motion.div
            key={idx}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              duration: 0.2,
              delay: (idx * stepMs) / 1000,
              ease: EASE_OUT,
            }}
          >
            {child}
          </motion.div>
        );
      })}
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

/**
 * Counts up from 0 to `value` over 150–300ms and always ends on the exact `value`.
 */
export function CountUp({
  value,
  format = "number",
  durationMs = 280,
  className,
}: CountUpProps) {
  const prefersReduced = useReducedMotion();
  const [animatedValue, setAnimatedValue] = React.useState<number>(value);

  React.useEffect(() => {
    if (prefersReduced || !Number.isFinite(value)) {
      return;
    }

    const duration = Math.min(Math.max(durationMs, 150), 300);
    const start = performance.now();
    let frameId = 0;

    const tick = (now: number) => {
      const elapsed = now - start;
      const progress = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      if (progress < 1) {
        setAnimatedValue(value * eased);
        frameId = requestAnimationFrame(tick);
      } else {
        setAnimatedValue(value);
      }
    };

    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [value, durationMs, prefersReduced]);

  const shownValue =
    prefersReduced || !Number.isFinite(value) ? value : animatedValue;

  const formattedValue =
    format === "inr"
      ? formatINR(Math.round(shownValue))
      : format === "percent"
        ? formatPercent(shownValue)
        : String(Math.round(shownValue));

  return <span className={className}>{formattedValue}</span>;
}
