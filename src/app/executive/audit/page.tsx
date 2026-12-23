import { ShieldCheck } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { PageHeader } from "@/components/layout/page-header";
import { RoleShell } from "@/components/role-shell";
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
import { getDemoModeFlag } from "@/features/cases/queries";
import { AuditVerifyBanner } from "@/features/executive/components/audit-verify-banner";
import { getExecutiveAuditLog } from "@/features/executive/queries";
import { formatDateTimeIST } from "@/lib/format";
import { getSingleParam, type SearchParamInput } from "@/lib/ui/search-params";

interface ExecutiveAuditPageProps {
  searchParams: Promise<SearchParamInput>;
}

export default async function ExecutiveAuditPage({
  searchParams,
}: ExecutiveAuditPageProps) {
  const params = await searchParams;
  const rawPage = getSingleParam(params, "page");

  const [profile, demoMode, { rows, totalCount, page, pageSize }] =
    await Promise.all([
      requireRole("executive"),
      getDemoModeFlag(),
      getExecutiveAuditLog(rawPage),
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
          title="Audit trail"
          description="Immutable system audit log. Free-text fields are redacted by design."
        />

        <AuditVerifyBanner />

        {rows.length === 0 ? (
          <EmptyState icon={ShieldCheck} message="No audit log entries recorded yet." />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead numeric>ID</TableHead>
                <TableHead>Time (IST)</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Action</TableHead>
                <TableHead>Entity</TableHead>
                <TableHead>Hash</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => (
                <TableRow key={row.id}>
                  <TableCell numeric className="font-mono">
                    {row.id}
                  </TableCell>
                  <TableCell className="tabular-nums whitespace-nowrap">
                    {formatDateTimeIST(row.created_at)}
                  </TableCell>
                  <TableCell>{row.actor_role ?? "system"}</TableCell>
                  <TableCell className="font-medium">{row.action}</TableCell>
                  <TableCell className="font-mono text-caption">
                    {row.entity}
                  </TableCell>
                  <TableCell className="font-mono text-caption text-muted-foreground">
                    {row.row_hash ? row.row_hash.slice(0, 12) : "—"}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}

        <Pagination
          page={page}
          pageSize={pageSize}
          totalCount={totalCount}
          basePath="/executive/audit"
        />
      </div>
    </RoleShell>
  );
}
