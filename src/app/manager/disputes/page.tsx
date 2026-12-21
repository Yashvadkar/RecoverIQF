import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { PageHeader } from "@/components/layout/page-header";
import { RoleShell } from "@/components/role-shell";
import { StatusBadge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/states";
import { getDemoModeFlag } from "@/features/cases/queries";
import { AssistanceWorklistSection } from "@/features/manager/components/assistance-worklist-section";
import { ResolveDisputeDialog } from "@/features/manager/components/resolve-dispute-dialog";
import { getManagerDisputes } from "@/features/manager/queries";
import { formatDateTimeIST } from "@/lib/format";

export default async function ManagerDisputesPage() {
  const [profile, demoMode, disputes] = await Promise.all([
    requireRole("l1_manager", "l2_manager"),
    getDemoModeFlag(),
    getManagerDisputes(),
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
          title="Disputes inbox"
          description="Borrower disputes routed for manager review."
        />

        {disputes.length === 0 ? (
          <EmptyState
            icon={AlertTriangle}
            message="No disputes are currently in your queue."
          />
        ) : (
          <div className="flex flex-col gap-3">
            {disputes.map((d) => {
              const isOpen = d.status === "open" || d.status === "under_review";
              return (
                <Card key={d.id} className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge
                        tone={
                          d.status === "resolved"
                            ? "paid"
                            : d.status === "rejected"
                              ? "risk-critical"
                              : "risk-high"
                        }
                        label={d.status.replaceAll("_", " ")}
                      />
                      {(d as { source?: string }).source === "borrower" ? (
                        <StatusBadge tone="info" label="Borrower (portal)" />
                      ) : null}
                      <Link
                        href={`/manager/cases/${d.case_id}`}
                        className="text-caption font-medium text-primary hover:underline"
                      >
                        View case
                      </Link>
                      <span className="text-caption text-muted-foreground tabular-nums">
                        {formatDateTimeIST(d.created_at)}
                      </span>
                    </div>
                    <p className="text-sm text-foreground">{d.reason}</p>
                    {d.resolution_note ? (
                      <p className="text-caption text-muted-foreground">
                        Resolution: {d.resolution_note}
                      </p>
                    ) : null}
                  </div>

                  {isOpen ? (
                    <div className="shrink-0">
                      <ResolveDisputeDialog disputeId={d.id} />
                    </div>
                  ) : null}
                </Card>
              );
            })}
          </div>
        )}

        {profile.role === "l2_manager" ? <AssistanceWorklistSection /> : null}
      </div>
    </RoleShell>
  );
}
