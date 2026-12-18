"use client";

import { RefreshCw, WifiOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RecoverIQLogo } from "@/components/ui/logo";

export default function OfflinePage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-background p-4 text-center">
      <div className="w-full max-w-sm space-y-5 rounded-xl border border-border bg-card p-6">
        <div className="flex justify-center">
          <RecoverIQLogo markClassName="text-primary" textClassName="text-foreground" />
        </div>

        <div className="flex justify-center">
          <WifiOff className="size-8 text-muted-foreground" strokeWidth={1.75} aria-hidden="true" />
        </div>

        <div className="space-y-1.5">
          <h1 className="text-title text-foreground">You are offline</h1>
          <p className="text-body-sm text-muted-foreground">
            Queued field actions remain safely stored on this device and will sync once connectivity returns.
          </p>
        </div>

        <Button
          type="button"
          size="field"
          className="w-full"
          onClick={() => window.location.reload()}
        >
          <RefreshCw className="size-4" strokeWidth={1.75} aria-hidden="true" />
          <span>Retry connection</span>
        </Button>
      </div>
    </main>
  );
}
