import { Award, Users } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { PageHeader } from "@/components/layout/page-header";
import { RoleShell } from "@/components/role-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/states";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { getDemoModeFlag } from "@/features/cases/queries";
import { TeamWorkloadChart } from "@/features/manager/components/team-workload-chart";
import { getManagerTeam } from "@/features/manager/queries";
import { formatINR, formatPercent } from "@/lib/format";

export default async function ManagerTeamPage() {
  const [profile, demoMode, { workload, performance, leaderboard }] =
    await Promise.all([
      requireRole("l1_manager", "l2_manager"),
      getDemoModeFlag(),
      getManagerTeam(),
    ]);

  const roleLabel =
    profile.role === "l2_manager" ? "L2 Manager" : "L1 Manager";
  const slots = workload.map((w) =>
    Math.max(0, (w.max_active_cases ?? 0) - (w.active_cases ?? 0))
  );
  const allZero =
    leaderboard.length === 0 ||
    leaderboard.every((r) => (r.recovered_amount ?? 0) === 0);

  return (
    <RoleShell
      role={profile.role === "l2_manager" ? "l2_manager" : "l1_manager"}
      userName={profile.full_name}
      userRoleLabel={roleLabel}
      demoMode={demoMode}
    >
      <div className="flex flex-col gap-6">
        <PageHeader
          title="Team"
          description="Agent capacity, 30-day performance, and branch leaderboard."
        />

        <section className="space-y-3">
          <h2 className="text-title text-foreground">Workload &amp; capacity</h2>
          {slots.length > 0 && (
            <dl className="grid grid-cols-2 gap-3 rounded-xl border border-border bg-card p-4 sm:grid-cols-3">
              {[
                ["Active cases", workload.reduce((sum, w) => sum + (w.active_cases ?? 0), 0)],
                ["Available slots", slots.reduce((sum, n) => sum + n, 0)],
                ["Agents with slots", slots.filter(n => n > 0).length + " / " + slots.length],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="text-sm text-muted-foreground">{label}</dt>
                  <dd className="text-xl font-semibold tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
          )}
          <TeamWorkloadChart workload={workload} />
          {workload.length === 0 ? (
            <EmptyState icon={Users} message="No agents found in your scope." />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Agent</TableHead>
                  <TableHead>Home pincode</TableHead>
                  <TableHead numeric>Active cases</TableHead>
                  <TableHead numeric>Capacity</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {workload.map((w) => (
                  <TableRow key={w.agent_id}>
                    <TableCell className="font-medium">{w.full_name}</TableCell>
                    <TableCell className="font-mono">{w.home_pincode ?? "—"}</TableCell>
                    <TableCell numeric>{w.active_cases ?? 0}</TableCell>
                    <TableCell numeric>{w.max_active_cases ?? 0}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </section>

        <section className="space-y-3">
          <h2 className="text-title text-foreground">Agent performance (30d)</h2>
          {performance.length === 0 ? (
            <EmptyState icon={Users} message="No performance data available yet." />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Agent</TableHead>
                  <TableHead numeric>Paid</TableHead>
                  <TableHead numeric>Recovered</TableHead>
                  <TableHead numeric>Rate</TableHead>
                  <TableHead numeric>Visits (30d)</TableHead>
                  <TableHead numeric>Calls (30d)</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {performance.map((p) => (
                  <TableRow key={p.agent_id}>
                    <TableCell className="font-medium">{p.full_name}</TableCell>
                    <TableCell numeric>{p.paid_cases ?? 0}</TableCell>
                    <TableCell numeric>{formatINR(p.recovered_amount ?? 0)}</TableCell>
                    <TableCell numeric>{formatPercent(p.recovery_rate_pct ?? 0)}</TableCell>
                    <TableCell numeric>{p.visits_30d ?? 0}</TableCell>
                    <TableCell numeric>{p.calls_30d ?? 0}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </section>

        <Card>
          <CardHeader>
            <CardTitle>Leaderboard (30 days)</CardTitle>
          </CardHeader>
          <CardContent>
            {allZero ? (
              <EmptyState
                icon={Award}
                message="No recoveries in this period yet."
              />
            ) : (
              <div className="divide-y divide-border">
                {leaderboard.map((row) => (
                  <div
                    key={row.agent_id}
                    className="flex items-center justify-between gap-3 py-3 text-sm"
                  >
                    <div className="flex items-center gap-3">
                      <span className="w-7 text-caption font-bold text-muted-foreground tabular-nums">
                        #{row.rank}
                      </span>
                      <span className="font-medium">{row.full_name}</span>
                    </div>
                    <div className="text-right tabular-nums">
                      <p className="font-semibold">{formatINR(row.recovered_amount)}</p>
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
