import { RevealText } from "@/components/ui/reveal-text";
import { RecoverIQLogo } from "@/components/ui/logo";
import { ArrowLeft, ShieldCheck, LockKeyhole } from "lucide-react";
import { LoginHero3D } from "@/components/three/login-hero";
import { LoginForm } from "./login-form";
import styles from "./login.module.css";
import { publicLandingUrl } from "@/lib/public-landing";
import { headers } from "next/headers";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const params = await searchParams;
  const initialError = params.error === "no-access"
    ? "Your account does not have active access. Contact your administrator."
    : undefined;
  const home = publicLandingUrl(process.env.NEXT_PUBLIC_LANDING_URL, (await headers()).get("host")) ||
    (process.env.NODE_ENV === "development" ? "http://localhost:5173/" : "/");

  return (
    <div className={styles.page}>
      <header>
        <a href={home} className={styles.brand}><RecoverIQLogo /></a>
        <a href={home}><ArrowLeft size={16} /> Back to home</a>
      </header>
      <main>
        <section className={styles.panel} aria-label="Portfolio preview">
          <h2>
            <RevealText text="One portfolio." tone="plain" />
            <br />
            <em><RevealText text="A clearer view." tone="light" delay={145} /></em>
          </h2>
          <p>Follow field visits, payment links and confirmed recoveries in one case timeline.</p>
          <LoginHero3D />
        </section>
        <section className={styles.form}>
          <div className={styles.tag}><LockKeyhole size={15} /> Staff portal</div>
          <h1><RevealText text="Welcome back" delay={80} /></h1>
          <p>Sign in with your bank-issued credentials.</p>
          <LoginForm initialError={initialError} />
          <small><ShieldCheck size={19} /> Access is limited to your assigned role.</small>
        </section>
      </main>
      <footer><span>RecoverIQ • Staff access only</span><span>Session activity is logged for audit purposes.</span></footer>
    </div>
  );
}
