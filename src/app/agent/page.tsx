import { Suspense } from "react";
import { Collections } from "@/components/charts/collections";
import { requireRole } from "@/lib/auth";
import { PageHeader } from "@/components/layout/page-header";
import { RoleShell } from "@/components/role-shell";
import { OfflineBanner } from "@/components/ui/offline-banner";
import { QueueRisk } from "@/features/cases/components/queue-risk";
import { Pagination } from "@/components/ui/pagination";
import { WorklistFiltersBar } from "@/features/cases/components/worklist-filters";
import { WorklistList } from "@/features/cases/components/worklist-list";
import { getAgentWorklist, getDemoModeFlag } from "@/features/cases/queries";
import {
  getSingleParam,
  type SearchParamInput,
} from "@/lib/ui/search-params";

interface AgentPageProps {
  searchParams: Promise<SearchParamInput>;
}

export default async function AgentPage({ searchParams }: AgentPageProps) {
  const params = await searchParams;
  const dpdBucket = getSingleParam(params, "dpd_bucket");
  const nextAction = getSingleParam(params, "next_action");
  const status = getSingleParam(params, "status");
  const rawPage = getSingleParam(params, "page");

  const [profile, demoMode, { rows, totalCount, page, pageSize }] =
    await Promise.all([
      requireRole("agent"),
      getDemoModeFlag(),
      getAgentWorklist({
        dpd_bucket: dpdBucket,
        next_action: nextAction,
        status,
        page: rawPage ? Number.parseInt(rawPage, 10) : 1,
      }),
    ]);

  const hasFilters = Boolean(dpdBucket || nextAction || status);

  return (
    <RoleShell
      role="agent"
      userName={profile.full_name}
      userRoleLabel="Field Agent"
      demoMode={demoMode}
    >
      <div className="flex flex-col gap-4">
        <PageHeader
          title="Assigned cases"
          description="Risk-sorted field recovery queue."
        />

        <OfflineBanner />
        <QueueRisk risks={rows.map((row) => row.risk_band)} />

        <Suspense fallback={<p role="status">Loading collections...</p>}>
          <Collections scope="My cases" />
        </Suspense>

        <WorklistFiltersBar
          basePath="/agent"
          currentParams={params}
          dpdBucket={dpdBucket}
          nextAction={nextAction}
          status={status}
        />

        <WorklistList rows={rows} hasFilters={hasFilters} />

        <Pagination
          page={page}
          pageSize={pageSize}
          totalCount={totalCount}
          basePath="/agent"
        />
      </div>
    </RoleShell>
  );
}
