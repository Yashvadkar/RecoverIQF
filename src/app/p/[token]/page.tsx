import { BorrowerPortalClient } from "@/features/borrower/components/borrower-portal-client";

interface BorrowerPortalPageProps {
  params: Promise<{ token: string }>;
}

export default async function BorrowerPortalPage({
  params,
}: BorrowerPortalPageProps) {
  const { token } = await params;
  return <BorrowerPortalClient token={token} />;
}
