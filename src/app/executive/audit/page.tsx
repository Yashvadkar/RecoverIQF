import Link from "next/link";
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
  const roles = [
    ["", "All events"], ["agent", "Agent"], ["l2_manager", "Branch"],
    ["l1_manager", "Regional"], ["executive", "Executive"], ["system", "System"],
  ];
  const role = roles.find(([key]) => key === getSingleParam(params, "role"))?.[0] ?? "";
  const rawPage = getSingleParam(params, "page");

  const [profile, demoMode, { rows, totalCount, page, pageSize }] =
    await Promise.all([
      requireRole("executive"),
      getDemoModeFlag(),
      getExecutiveAuditLog(rawPage, role),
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
        <nav aria-label="Filter audit trail by role" className="flex flex-wrap items-center gap-1.5">
          {roles.map(([key, label]) => (
            <Link key={key} href={key ? "/executive/audit?role=" + key : "/executive/audit"}
              scroll={false} prefetch={false} aria-current={role === key ? "page" : undefined}
              className="inline-flex min-h-11 items-center rounded-full border border-border px-3 text-sm font-medium hover:border-primary aria-[current=page]:border-primary aria-[current=page]:bg-primary aria-[current=page]:text-primary-foreground">
              {label}
            </Link>
          ))}
          <span className="ml-auto text-sm tabular-nums text-muted-foreground" role="status">
            {totalCount} {totalCount === 1 ? "event" : "events"}
          </span>
        </nav>

        {rows.length === 0 ? (
          <EmptyState icon={ShieldCheck} message={role ? "No audit events for this role." : "No audit log entries recorded yet."} />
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
