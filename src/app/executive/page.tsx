import {
  AlertTriangle,
  Briefcase,
  CheckCircle2,
  IndianRupee,
  TrendingUp,
} from "lucide-react";
import { requireRole } from "@/lib/auth";
import { PageHeader } from "@/components/layout/page-header";
import { StatCard } from "@/components/layout/stat-card";
import { CountUp } from "@/components/motion/primitives";
import { RoleShell } from "@/components/role-shell";
import { getDemoModeFlag } from "@/features/cases/queries";
import { OverviewCharts } from "@/features/executive/components/overview-charts";
import { ExecutivePipelineDiagram } from "@/features/executive/components/pipeline-diagram";
import { getExecutiveOverview } from "@/features/executive/queries";
import { formatINR } from "@/lib/format";

export default async function ExecutivePage() {
  const [profile, demoMode, { kpis, ageing, collections }] =
    await Promise.all([
      requireRole("executive"),
      getDemoModeFlag(),
      getExecutiveOverview(),
    ]);

  return (
    <RoleShell
      role="executive"
      userName={profile.full_name}
      userRoleLabel="Executive"
      demoMode={demoMode}
    >
      <div className="flex flex-col gap-6">
        <PageHeader
          title="Executive summary"
          actions={<a className="inline-flex min-h-11 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:opacity-90" href="#ageing">
            Explore ageing ↓
          </a>}
          description="Organization-wide recovery performance and portfolio ageing."
        />

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard
            label="Recovered total"
            icon={IndianRupee}
            value={
              <CountUp
                value={kpis?.recovered_total ?? 0}
                format="inr"
              />
            }
            hint={`${kpis?.paid_cases ?? 0} paid of ${kpis?.total_cases ?? 0} total`}
          />
          <StatCard
            label="Overdue total"
            icon={Briefcase}
            value={
              <CountUp
                value={kpis?.overdue_total ?? 0}
                format="inr"
              />
            }
            hint={`${kpis?.open_cases ?? 0} open cases`}
          />
          <StatCard
            label="Collection rate"
            icon={TrendingUp}
            value={
              <CountUp
                value={kpis?.collection_rate_pct ?? 0}
                format="percent"
              />
            }
            hint={`${kpis?.open_promises ?? 0} open promises`}
          />
          <StatCard
            label="Estimated cost"
            icon={AlertTriangle}
            value={
              <CountUp
                value={kpis?.estimated_cost ?? 0}
                format="inr"
              />
            }
            hint="Estimated, based on assumed unit costs"
          />
        </div>

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard
            label="Escalated"
            value={kpis?.escalated_cases ?? 0}
            hint={`${kpis?.broken_promises_30d ?? 0} broken promises (30d)`}
          />
          <StatCard
            label="Disputes"
            value={kpis?.dispute_cases ?? 0}
          />
          <StatCard
            label="Field visits"
            icon={CheckCircle2}
            value={kpis?.visits_total ?? 0}
            hint={`${kpis?.calls_total ?? 0} calls logged`}
          />
          <StatCard
            label="Cost / ₹100 recovered"
            value={formatINR(kpis?.cost_per_100_recovered ?? 0)}
            hint="Estimated, based on assumed unit costs"
          />
        </div>

        <ExecutivePipelineDiagram
          totalCases={kpis?.total_cases ?? 0}
          openCases={kpis?.open_cases ?? 0}
          paidCases={kpis?.paid_cases ?? 0}
          escalatedCases={kpis?.escalated_cases ?? 0}
          disputeCases={kpis?.dispute_cases ?? 0}
          openPromises={kpis?.open_promises ?? 0}
        />

        <OverviewCharts ageing={ageing} collections={collections} />
      </div>
    </RoleShell>
  );
}
