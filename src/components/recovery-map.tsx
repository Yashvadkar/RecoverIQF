"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { ChevronDown, MapPinned } from "lucide-react";

const Regions = dynamic(() => import("./regions"), {
  ssr: false,
  loading: () => <p className="p-6">Loading regional demo…</p>,
});

export function RecoveryMap() {
  const [open, setOpen] = useState(false);
  return (
    <section className="min-w-0 rounded-2xl border bg-white text-[#103739]">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}
        className="flex w-full items-center gap-3 p-5 text-left">
        <MapPinned className="shrink-0 text-[#897328]" />
        <span className="grow font-semibold">India recovery map
          <span className="block text-xs font-normal text-[#536966]">Sample portfolio · 36 states and union territories</span>
        </span>
        <ChevronDown className={open ? "rotate-180" : ""} />
      </button>
      {open && <Regions />}
    </section>
  );
}
