import { notFound } from "next/navigation";
import { AccountWorkspace } from "@/features/borrower/components/account-workspace";
export default function Page() {
  if (process.env.NODE_ENV !== "development" || process.env.DEMO_MODE !== "true") notFound();
  return <AccountWorkspace resolve />;
}
