import Link from "next/link";
import { MapPin, Phone } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { PageHeader } from "@/components/layout/page-header";
import { RoleShell } from "@/components/role-shell";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/states";
import { AgentVisitSuggestions } from "@/features/cases/components/agent-visit-suggestions";
import {
  getAgentActivityLists,
  getDemoModeFlag,
} from "@/features/cases/queries";
import { formatDateTimeIST, formatDurationSeconds } from "@/lib/format";

export default async function AgentVisitsPage() {
  const [profile, demoMode] = await Promise.all([
    requireRole("agent"),
    getDemoModeFlag(),
  ]);

  const { visits, callLogs } = await getAgentActivityLists(profile.id);

  return (
    <RoleShell
      role="agent"
      userName={profile.full_name}
      userRoleLabel="Field Agent"
      demoMode={demoMode}
    >
      <div className="flex flex-col gap-6">
        <PageHeader
          title="Visits & calls"
          description="Your recent field check-ins and call logs."
        />

        <AgentVisitSuggestions />

        <section className="space-y-2.5">
          <h2 className="label-caps text-muted-foreground">Field visits</h2>
          {visits.length === 0 ? (
            <EmptyState icon={MapPin} message="No field visits logged yet." />
          ) : (
            <div className="grid gap-2.5 md:grid-cols-2">
              {visits.map((v) => (
                <Link key={v.id} href={`/agent/cases/${v.case_id}`}>
                  <Card className="space-y-1 transition-colors duration-150 hover:border-primary/40">
                    <div className="flex items-center justify-between gap-2 text-sm">
                      <span className="font-semibold capitalize">
                        {(v.outcome ?? "visit").replaceAll("_", " ")}
                      </span>
                      <span className="text-caption text-muted-foreground tabular-nums">
                        {formatDateTimeIST(v.checked_in_at)}
                      </span>
                    </div>
                    <p className="text-caption text-muted-foreground tabular-nums">
                      Accuracy: {Math.round(v.accuracy_m ?? 0)} m
                    </p>
                  </Card>
                </Link>
              ))}
            </div>
          )}
        </section>

        <section className="space-y-2.5">
          <h2 className="label-caps text-muted-foreground">Call logs</h2>
          {callLogs.length === 0 ? (
            <EmptyState icon={Phone} message="No calls logged yet." />
          ) : (
            <div className="grid gap-2.5 md:grid-cols-2">
              {callLogs.map((c) => (
                <Link key={c.id} href={`/agent/cases/${c.case_id}`}>
                  <Card className="space-y-1 transition-colors duration-150 hover:border-primary/40">
                    <div className="flex items-center justify-between gap-2 text-sm">
                      <span className="font-semibold capitalize">
                        {c.outcome.replaceAll("_", " ")}
                      </span>
                      <span className="text-caption text-muted-foreground tabular-nums">
                        {formatDateTimeIST(c.called_at)}
                      </span>
                    </div>
                    <p className="text-caption text-muted-foreground tabular-nums">
                      Duration: {formatDurationSeconds(c.duration_s)}
                    </p>
                  </Card>
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>
    </RoleShell>
  );
}
