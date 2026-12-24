import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { publicLandingUrl } from "@/lib/public-landing";
import LandingPage from "@/features/landing/LandingPage";
import { getProfile, HOME_BY_ROLE } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export default async function Home() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) {
    const profile = await getProfile();
    if (!profile) redirect("/auth/no-access");
    redirect(HOME_BY_ROLE[profile.role]);
  }

  const landing = publicLandingUrl(process.env.NEXT_PUBLIC_LANDING_URL, (await headers()).get("host"));
  if (landing) redirect(landing);
  return <LandingPage />;
}
