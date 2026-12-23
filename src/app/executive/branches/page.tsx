import { Award, Building2, Users } from "lucide-react";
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
import { BranchComparisonChart } from "@/features/executive/components/branch-comparison-chart";
import { BranchSkylineCss3D } from "@/features/executive/components/branch-skyline-css3d";
import { getExecutiveBranches } from "@/features/executive/queries";
import { formatINR, formatPercent } from "@/lib/format";

export default async function ExecutiveBranchesPage() {
  const [profile, demoMode, { branches, performance, leaderboard }] =
    await Promise.all([
      requireRole("executive"),
      getDemoModeFlag(),
      getExecutiveBranches(),
    ]);

  const allZero =
    leaderboard.length === 0 ||
    leaderboard.every((r) => (r.recovered_amount ?? 0) === 0);

  return (
    <RoleShell
      role="executive"
      userName={profile.full_name}
      userRoleLabel="Executive"
      demoMode={demoMode}
    >
      <div className="flex flex-col gap-6">
        <PageHeader
          title="Branches &amp; agents"
          description="Branch comparison, agent performance, and 30-day leaderboard."
        />

        <section className="space-y-3">
          <h2 className="text-title text-foreground">Branch comparison</h2>
          <BranchComparisonChart branches={branches} />
          <BranchSkylineCss3D branches={branches} />
          {branches.length === 0 ? (
            <EmptyState icon={Building2} message="No branch data available yet." />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Branch</TableHead>
                  <TableHead>Region</TableHead>
                  <TableHead numeric>Open</TableHead>
                  <TableHead numeric>Overdue</TableHead>
                  <TableHead numeric>Recovered</TableHead>
                  <TableHead numeric>Rate</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {branches.map((b) => (
                  <TableRow key={b.branch_id}>
                    <TableCell className="font-medium">
                      {b.branch_name}
                      <p className="text-caption text-muted-foreground">
                        {b.city}, {b.state}
                      </p>
                    </TableCell>
                    <TableCell>{b.region_name ?? "—"}</TableCell>
                    <TableCell numeric>{b.open_cases ?? 0}</TableCell>
                    <TableCell numeric>{formatINR(b.overdue_total ?? 0)}</TableCell>
                    <TableCell numeric>{formatINR(b.recovered_total ?? 0)}</TableCell>
                    <TableCell numeric>
                      {formatPercent(b.collection_rate_pct ?? 0)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </section>

        <section className="space-y-3">
          <h2 className="text-title text-foreground">Agent performance (30d)</h2>
          {performance.length === 0 ? (
            <EmptyState icon={Users} message="No agent performance data yet." />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Agent</TableHead>
                  <TableHead numeric>Active</TableHead>
                  <TableHead numeric>Paid</TableHead>
                  <TableHead numeric>Recovered</TableHead>
                  <TableHead numeric>Rate</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {performance.map((p) => (
                  <TableRow key={p.agent_id}>
                    <TableCell className="font-medium">{p.full_name}</TableCell>
                    <TableCell numeric>{p.active_cases ?? 0}</TableCell>
                    <TableCell numeric>{p.paid_cases ?? 0}</TableCell>
                    <TableCell numeric>{formatINR(p.recovered_amount ?? 0)}</TableCell>
                    <TableCell numeric>{formatPercent(p.recovery_rate_pct ?? 0)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </section>

        <Card>
          <CardHeader>
            <CardTitle>Organization leaderboard (30 days)</CardTitle>
          </CardHeader>
          <CardContent>
            {allZero ? (
              <EmptyState icon={Award} message="No recoveries in this period yet." />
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
