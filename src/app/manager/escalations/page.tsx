import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { PageHeader } from "@/components/layout/page-header";
import { RoleShell } from "@/components/role-shell";
import { StatusBadge } from "@/components/ui/badge";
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
import { ReassignDialog } from "@/features/manager/components/reassign-dialog";
import { getManagerEscalations } from "@/features/manager/queries";
import { formatINR, formatMaskedValue } from "@/lib/format";

export default async function ManagerEscalationsPage() {
  const [profile, demoMode, { cases, agents }] = await Promise.all([
    requireRole("l1_manager", "l2_manager"),
    getDemoModeFlag(),
    getManagerEscalations(),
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
          title="Escalations"
          description="Broken-promise cases requiring manager reassignment."
        />

        {cases.length === 0 ? (
          <EmptyState
            icon={ArrowUpRight}
            message="No escalated cases right now."
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Borrower / Account</TableHead>
                <TableHead>City</TableHead>
                <TableHead>Status</TableHead>
                <TableHead numeric>DPD</TableHead>
                <TableHead numeric>Remaining</TableHead>
                <TableHead>Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {cases.map((item) => (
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
                    <StatusBadge tone="risk-critical" label="Escalated" />
                  </TableCell>
                  <TableCell numeric>{item.dpd ?? 0}</TableCell>
                  <TableCell numeric>{formatINR(item.amount_remaining ?? 0)}</TableCell>
                  <TableCell>
                    {item.id ? (
                      <ReassignDialog
                        caseId={item.id}
                        branchId={item.branch_id}
                        currentAgentId={item.assigned_agent_id}
                        agents={agents}
                        triggerLabel="Reassign & clear"
                      />
                    ) : null}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>
    </RoleShell>
  );
}
