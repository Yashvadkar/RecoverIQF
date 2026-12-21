import { Award, CheckCircle2, IndianRupee, TrendingUp } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { PageHeader } from "@/components/layout/page-header";
import { StatCard } from "@/components/layout/stat-card";
import { RoleShell } from "@/components/role-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/states";
import { AgentProgressCharts } from "@/features/cases/components/agent-progress-charts";
import { getAgentProgress, getDemoModeFlag } from "@/features/cases/queries";
import { formatINR, formatPercent } from "@/lib/format";

export default async function AgentProgressPage() {
  const [profile, demoMode] = await Promise.all([
    requireRole("agent"),
    getDemoModeFlag(),
  ]);

  const { performance, leaderboard } = await getAgentProgress(profile.id);
  const allZero =
    leaderboard.length === 0 ||
    leaderboard.every((row) => (row.recovered_amount ?? 0) === 0);

  return (
    <RoleShell
      role="agent"
      userName={profile.full_name}
      userRoleLabel="Field Agent"
      demoMode={demoMode}
    >
      <div className="flex flex-col gap-6">
        <PageHeader
          title="My progress"
          description="Your recovery performance and 30-day branch standing."
        />

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard
            label="Recovered"
            icon={IndianRupee}
            value={formatINR(performance?.recovered_amount ?? 0)}
          />
          <StatCard
            label="Recovery rate"
            icon={TrendingUp}
            value={formatPercent(performance?.recovery_rate_pct ?? 0)}
          />
          <StatCard
            label="Paid cases"
            icon={CheckCircle2}
            value={performance?.paid_cases ?? 0}
          />
          <StatCard
            label="Active cases"
            value={performance?.active_cases ?? 0}
            hint={`${performance?.visits_30d ?? 0} visits · ${performance?.calls_30d ?? 0} calls (30d)`}
          />
        </div>

        <AgentProgressCharts
          recoveredAmount={performance?.recovered_amount ?? 0}
          paidCases={performance?.paid_cases ?? 0}
          activeCases={performance?.active_cases ?? 0}
          visits30d={performance?.visits_30d ?? 0}
          calls30d={performance?.calls_30d ?? 0}
        />

        <Card>
          <CardHeader>
            <CardTitle>Branch leaderboard (30 days)</CardTitle>
          </CardHeader>
          <CardContent>
            {allZero ? (
              <EmptyState
                icon={Award}
                message="No recoveries in this period yet."
              />
            ) : (
              <div className="flex flex-col divide-y divide-border">
                {leaderboard.map((row) => (
                  <div
                    key={row.agent_id}
                    className="flex items-center justify-between gap-3 py-3 text-sm"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-7 text-caption font-bold text-muted-foreground tabular-nums">
                        #{row.rank}
                      </span>
                      <span className="truncate font-medium">
                        {row.full_name}
                        {row.is_me ? " (You)" : ""}
                      </span>
                    </div>
                    <div className="text-right tabular-nums">
                      <p className="font-semibold">
                        {formatINR(row.recovered_amount)}
                      </p>
                      <p className="text-caption text-muted-foreground">
                        {row.cases_paid} paid
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </RoleShell>
  );
}
