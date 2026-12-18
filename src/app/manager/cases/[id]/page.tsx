import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { PageHeader } from "@/components/layout/page-header";
import { RoleShell } from "@/components/role-shell";
import { Button } from "@/components/ui/button";
import { CaseDetailTabs } from "@/features/cases/components/case-detail-tabs";
import { getCaseDetail, getDemoModeFlag } from "@/features/cases/queries";
import { formatMaskedValue } from "@/lib/format";

interface ManagerCaseDetailPageProps {
  params: Promise<{ id: string }>;
}

export default async function ManagerCaseDetailPage({
  params,
}: ManagerCaseDetailPageProps) {
  const [{ id }, profile, demoMode] = await Promise.all([
    params,
    requireRole("l1_manager", "l2_manager"),
    getDemoModeFlag(),
  ]);

  const includePii = profile.role === "l2_manager";
  const detail = await getCaseDetail(id, includePii);
  if (!detail) {
    notFound();
  }

  const isAnonymised = detail.borrowerPii?.full_name === "Anonymised";
  const displayName = isAnonymised
    ? "Anonymised (retention policy)"
    : detail.borrowerPii?.full_name ??
      formatMaskedValue(detail.worklist.masked_name);

  const roleLabel =
    profile.role === "l2_manager" ? "L2 Manager" : "L1 Manager";

  return (
    <RoleShell
      role={profile.role === "l2_manager" ? "l2_manager" : "l1_manager"}
      userName={profile.full_name}
      userRoleLabel={roleLabel}
      demoMode={demoMode}
    >
      <div className="flex flex-col gap-4">
        <div>
          <Button asChild variant="ghost" size="sm" className="-ml-2">
            <Link href="/manager">
              <ArrowLeft className="size-4" strokeWidth={1.75} aria-hidden="true" />
              <span>Back to portfolio</span>
            </Link>
          </Button>
        </div>

        <PageHeader
          title={displayName}
          description={`Account ${formatMaskedValue(detail.worklist.account_masked)}`}
        />

        <CaseDetailTabs data={detail} />
      </div>
    </RoleShell>
  );
}
