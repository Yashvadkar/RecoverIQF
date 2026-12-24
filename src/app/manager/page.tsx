import Link from "next/link";
import { AlertTriangle, Briefcase, CheckCircle2, IndianRupee } from "lucide-react";
import { Suspense } from "react";
import { Collections } from "@/components/charts/collections";
import { requireRole } from "@/lib/auth";
import { PageHeader } from "@/components/layout/page-header";
import { StatCard } from "@/components/layout/stat-card";
import { RecoveryMap } from "@/components/recovery-map";
import { RoleShell } from "@/components/role-shell";
import { StatusBadge } from "@/components/ui/badge";
import { Pagination } from "@/components/ui/pagination";
import { EmptyState } from "@/components/ui/states";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { parseCity } from "@/features/cases/city";
import { WorklistFiltersBar } from "@/features/cases/components/worklist-filters";
import { getDemoModeFlag } from "@/features/cases/queries";
import { ManagerPortfolioChart } from "@/features/manager/components/manager-portfolio-chart";
import { ReassignDialog } from "@/features/manager/components/reassign-dialog";
import { getManagerPortfolio } from "@/features/manager/queries";
import { formatINR, formatMaskedValue } from "@/lib/format";
import { getSingleParam, type SearchParamInput } from "@/lib/ui/search-params";
import {
  getCaseStatusMeta,
  getNextActionLabel,
  getRiskBadgeMeta,
} from "@/lib/ui/status-maps";

interface ManagerPageProps {
  searchParams: Promise<SearchParamInput>;
}

export default async function ManagerPage({ searchParams }: ManagerPageProps) {
  const params = await searchParams;
  const dpdBucket = getSingleParam(params, "dpd_bucket");
  const nextAction = getSingleParam(params, "next_action");
  const status = getSingleParam(params, "status");
  const city = parseCity(getSingleParam(params, "city"));
  const rawPage = getSingleParam(params, "page");

  const [profile, demoMode, { kpis, rows, totalCount, page, pageSize, agents }] =
    await Promise.all([
      requireRole("l1_manager", "l2_manager"),
      getDemoModeFlag(),
      getManagerPortfolio({
        city,
        dpd_bucket: dpdBucket,
        next_action: nextAction,
        status,
        page: rawPage ? Number.parseInt(rawPage, 10) : 1,
      }),
    ]);

  const roleLabel =
    profile.role === "l2_manager" ? "L2 Manager" : "L1 Manager";

  return (
    <RoleShell
      role={profile.role === "l2_manager" ? "l2_manager" : "l1_manager"}
      userName={profile.full_name}
      userRoleLabel={roleLabel}
      demoMode={demoMode}
    >
      <div className="flex flex-col gap-6">
        <PageHeader
          actions={<a className="inline-flex min-h-11 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:opacity-90" href="#queue">
            Jump to cases ↓
          </a>}
          title="Portfolio queue"
          description={profile.role === "l2_manager"
            ? "Track your branch workload and review case assignments."
            : "Compare cases across cities in your region."}
        />

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard
            label="Open cases"
            icon={Briefcase}
            value={kpis?.open_cases ?? 0}
          />
          <StatCard
            label="Recovered"
            icon={IndianRupee}
            value={formatINR(kpis?.recovered_total ?? 0)}
          />
          <StatCard
            label="Paid cases"
            icon={CheckCircle2}
            value={kpis?.paid_cases ?? 0}
          />
          <StatCard
            label="Escalated"
            icon={AlertTriangle}
            value={kpis?.escalated_cases ?? 0}
          />
        </div>

        <ManagerPortfolioChart
          openCases={kpis?.open_cases ?? 0}
          paidCases={kpis?.paid_cases ?? 0}
          escalatedCases={kpis?.escalated_cases ?? 0}
        />

        <Suspense fallback={<p role="status">Loading collections...</p>}>
          <Collections scope={roleLabel} />
        </Suspense>

        {demoMode && <RecoveryMap />}

        <WorklistFiltersBar
          basePath="/manager"
          currentParams={params}
          city={city}
          totalCount={totalCount}
          dpdBucket={dpdBucket}
          nextAction={nextAction}
          status={status}
        />

        {rows.length === 0 ? (
          <EmptyState
            icon={Briefcase}
            message="No portfolio cases match the current filters."
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Borrower / Account</TableHead>
                <TableHead>City</TableHead>
                <TableHead>Risk</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Next action</TableHead>
                <TableHead numeric>DPD</TableHead>
                <TableHead numeric>Remaining</TableHead>
                <TableHead>Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((item) => {
                const risk = getRiskBadgeMeta(item.risk_band);
                const st = getCaseStatusMeta(item.status);
                return (
                  <TableRow key={item.id}>
                    <TableCell>
                      <Link
                        href={`/manager/cases/${item.id}`}
                        className="font-medium text-primary hover:underline"
                      >
                        {formatMaskedValue(item.masked_name)}
                      </Link>
                      <p className="font-mono text-caption text-muted-foreground">
                        {formatMaskedValue(item.account_masked)}
                      </p>
                    </TableCell>
                    <TableCell>{item.city ?? "—"}</TableCell>
                    <TableCell>
                      <StatusBadge
                        tone={risk.tone}
                        label={`${risk.label}${item.risk_score !== null ? ` (${item.risk_score})` : ""}`}
                      />
                    </TableCell>
                    <TableCell>
                      <StatusBadge tone={st.tone} label={st.label} />
                    </TableCell>
                    <TableCell>{getNextActionLabel(item.next_action)}</TableCell>
                    <TableCell numeric>{item.dpd ?? 0}</TableCell>
                    <TableCell numeric>
                      {formatINR(item.amount_remaining ?? 0)}
                    </TableCell>
                    <TableCell>
                      {item.id ? (
                        <ReassignDialog
                          caseId={item.id}
                          branchId={item.branch_id}
                          currentAgentId={item.assigned_agent_id}
                          agents={agents}
                        />
                      ) : null}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}

        <Pagination
          page={page}
          pageSize={pageSize}
          totalCount={totalCount}
          basePath="/manager"
        />
      </div>
    </RoleShell>
  );
}
