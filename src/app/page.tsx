import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { publicLandingUrl } from "@/lib/public-landing";
import LandingPage from "@/features/landing/LandingPage";
import { getProfile, HOME_BY_ROLE } from "@/lib/auth";

export default async function Home() {
  const profile = await getProfile();
  if (profile) {
    redirect(HOME_BY_ROLE[profile.role]);
  }

  const landing = publicLandingUrl(process.env.NEXT_PUBLIC_LANDING_URL, (await headers()).get("host"));
  if (landing) redirect(landing);
  return <LandingPage />;
}
