import { requireRole } from "@/lib/auth";
import { PageHeader } from "@/components/layout/page-header";
import { RoleShell } from "@/components/role-shell";
import { getDemoModeFlag } from "@/features/cases/queries";
import { LearningLoopClient } from "@/features/manager/components/learning-loop-client";
import { getWeightProposals } from "@/features/manager/queries";

export default async function ManagerLearningPage() {
  const [profile, demoMode, proposals] = await Promise.all([
    requireRole("l1_manager"),
    getDemoModeFlag(),
    getWeightProposals(),
  ]);

  return (
    <RoleShell
      role="l1_manager"
      userName={profile.full_name}
      userRoleLabel="L1 Manager"
      demoMode={demoMode}
    >
      <div className="flex flex-col gap-6">
        <PageHeader
          title="Learning loop"
          description="Review proposed risk-weight updates based on closed case outcomes."
        />
        <LearningLoopClient proposals={proposals} />
      </div>
    </RoleShell>
  );
}
