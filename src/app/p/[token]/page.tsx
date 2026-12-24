import { AccountWorkspace } from "@/features/borrower/components/account-workspace";
import { BorrowerPortalClient } from "@/features/borrower/components/borrower-portal-client";

interface BorrowerPortalPageProps {
  params: Promise<{ token: string }>;
}

export default async function BorrowerPortalPage({
  params,
}: BorrowerPortalPageProps) {
  const { token } = await params;
  if (token === "demo" && process.env.NODE_ENV === "development" && process.env.DEMO_MODE === "true") return <AccountWorkspace />;
  return <BorrowerPortalClient key={token} token={token} />;
}
