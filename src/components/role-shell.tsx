"use client";

import * as React from "react";
import {
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  Briefcase,
  Building2,
  CalendarCheck,
  LayoutDashboard,
  MapPin,
  MessageSquareText,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  TrendingUp,
  Users,
} from "lucide-react";
import { BorrowerUpdates } from "./borrower-updates";
import { signOut } from "@/app/login/actions";
import { AppShell, type NavItem } from "@/components/ui/app-shell";
import { clearOfflineStore } from "@/lib/offline/db";

export type ShellRole = "agent" | "l2_manager" | "l1_manager" | "executive";

const NAV_BY_ROLE: Record<ShellRole, NavItem[]> = {
  agent: [
    { href: "/agent", label: "Cases", icon: Briefcase, exact: true },
    { href: "/agent/visits", label: "Visits", icon: MapPin },
    { href: "/agent/promises", label: "Promises", icon: CalendarCheck },
    { href: "/agent/progress", label: "Progress", icon: TrendingUp },
  ],
  l2_manager: [
    { href: "/manager", label: "Portfolio", icon: LayoutDashboard, exact: true },
    { href: "/manager/team", label: "Team", icon: Users },
    { href: "/manager/disputes", label: "Disputes", icon: AlertTriangle },
    { href: "/manager/escalations", label: "Escalations", icon: ArrowUpRight },
    { href: "/manager/live", label: "Live Field", icon: MapPin },
  ],
  l1_manager: [
    { href: "/manager", label: "Portfolio", icon: LayoutDashboard, exact: true },
    { href: "/manager/team", label: "Team", icon: Users },
    { href: "/manager/disputes", label: "Disputes", icon: AlertTriangle },
    { href: "/manager/escalations", label: "Escalations", icon: ArrowUpRight },
    { href: "/manager/live", label: "Live Field", icon: MapPin },
    { href: "/manager/learning", label: "Learning Loop", icon: SlidersHorizontal },
  ],
  executive: [
    { href: "/executive", label: "Overview", icon: BarChart3, exact: true },
    { href: "/executive/branches", label: "Branches", icon: Building2 },
    { href: "/executive/sentiment", label: "Sentiment", icon: MessageSquareText },
    { href: "/executive/learning", label: "Learning Loop", icon: SlidersHorizontal },
    { href: "/executive/audit", label: "Audit Trail", icon: ShieldCheck },
    { href: "/executive/config", label: "Config", icon: Settings },
  ],
};

export interface RoleShellProps {
  role: ShellRole;
  userName: string;
  userRoleLabel: string;
  demoMode?: boolean;
  statusSlot?: React.ReactNode;
  children: React.ReactNode;
}

export function RoleShell({
  role,
  userName,
  userRoleLabel,
  demoMode = false,
  statusSlot,
  children,
}: RoleShellProps) {
  const [, startTransition] = React.useTransition();

  const handleSignOut = React.useCallback(() => {
    startTransition(async () => {
      try {
        await clearOfflineStore();
      } catch {
        // Proceed with sign-out even if IndexedDB is unavailable
      }
      await signOut();
    });
  }, []);

  return (
    <AppShell
      navItems={NAV_BY_ROLE[role]}
      userName={userName}
      userRoleLabel={userRoleLabel}
      demoMode={demoMode}
      statusSlot={statusSlot}
      onSignOut={handleSignOut}
    >
      <BorrowerUpdates demo={demoMode} />
      {children}
    </AppShell>
  );
}
