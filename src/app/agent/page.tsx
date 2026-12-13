import { requireRole } from "@/lib/auth";
import { PageHeader } from "@/components/layout/page-header";
import { RoleShell } from "@/components/role-shell";
import { Pagination } from "@/components/ui/pagination";
import { WorklistFiltersBar } from "@/features/cases/components/worklist-filters";
import { WorklistList } from "@/features/cases/components/worklist-list";
import { getAgentWorklist, getDemoModeFlag } from "@/features/cases/queries";
import {
  buildQueryHref,
  getSingleParam,
  type SearchParamInput,
} from "@/lib/ui/search-params";

interface AgentPageProps {
  searchParams: Promise<SearchParamInput>;
}

export default async function AgentPage({ searchParams }: AgentPageProps) {
  const [profile, params, demoMode] = await Promise.all([
    requireRole("agent"),
    searchParams,
    getDemoModeFlag(),
  ]);

  const dpdBucket = getSingleParam(params, "dpd_bucket");
  const nextAction = getSingleParam(params, "next_action");
  const status = getSingleParam(params, "status");
  const rawPage = getSingleParam(params, "page");

  const { rows, totalCount, page, pageSize } = await getAgentWorklist({
    dpd_bucket: dpdBucket,
    next_action: nextAction,
    status,
    page: rawPage ? Number.parseInt(rawPage, 10) : 1,
  });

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
          prevHref={buildQueryHref("/agent", params, { page: page - 1 })}
          nextHref={buildQueryHref("/agent", params, { page: page + 1 })}
        />
      </div>
    </RoleShell>
  );
}
