import { requireRole } from "@/lib/auth";
import { PageHeader } from "@/components/layout/page-header";
import { RoleShell } from "@/components/role-shell";
import { getDemoModeFlag } from "@/features/cases/queries";
import { LiveFieldClient } from "@/features/manager/components/live-field-client";
import { getLiveFieldActivity } from "@/features/manager/queries";

export default async function ManagerLivePage() {
  const [profile, demoMode, items] = await Promise.all([
    requireRole("l1_manager", "l2_manager"),
    getDemoModeFlag(),
    getLiveFieldActivity(),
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
          title="Live field activity"
          description="Check-ins from the last 24 hours, updated in real time."
        />

        <LiveFieldClient items={items} />
      </div>
    </RoleShell>
  );
}
