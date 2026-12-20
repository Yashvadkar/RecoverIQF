import { redirect } from "next/navigation";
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

  return <LandingPage />;
}
