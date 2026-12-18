import { requireRole } from "@/lib/auth";
import { PageHeader } from "@/components/layout/page-header";
import { RoleShell } from "@/components/role-shell";
import { getDemoModeFlag } from "@/features/cases/queries";
import { LearningLoopClient } from "@/features/manager/components/learning-loop-client";
import { getWeightProposals } from "@/features/manager/queries";

export default async function ExecutiveLearningPage() {
  const [profile, demoMode, proposals] = await Promise.all([
    requireRole("executive"),
    getDemoModeFlag(),
    getWeightProposals(),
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
          title="Learning loop"
          description="Review and approve proposed risk-weight updates."
        />
        <LearningLoopClient proposals={proposals} />
      </div>
    </RoleShell>
  );
}
