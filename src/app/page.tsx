import { redirect } from "next/navigation";
import LandingPage from "@/features/landing/LandingPage";
import { getProfile, HOME_BY_ROLE } from "@/lib/auth";
import LandingPage from "@/features/landing/LandingPage";

export default async function Home() {
  const profile = await getProfile();
  if (profile) {
    redirect(HOME_BY_ROLE[profile.role]);
  }
  return <LandingPage />;
}
