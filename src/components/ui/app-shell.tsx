"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ChevronLeft,
  ChevronRight,
  LogOut,
  type LucideIcon,
} from "lucide-react";
import { DemoDataBadge } from "@/components/ui/demo-badge";
import styles from "./staff.module.css";
import { VaultLogo } from "./vault-logo";
import { cn } from "@/lib/utils";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  exact?: boolean;
}

export interface AppShellProps {
  navItems: NavItem[];
  userName: string;
  userRoleLabel: string;
  onSignOut: () => void;
  demoMode?: boolean;
  statusSlot?: React.ReactNode;
  children: React.ReactNode;
}

function useNavPill(pathname: string) {
  const rail = React.useRef<HTMLElement | null>(null);
  const move = React.useCallback((link: HTMLElement | null) => {
    const node = rail.current;
    if (!node) return;
    if (!link) {
      node.style.removeProperty("--pill-width");
      return;
    }
    node.style.setProperty("--pill-width", link.offsetWidth + "px");
    node.style.setProperty("--pill-height", link.offsetHeight + "px");
    node.style.setProperty("--pill-x", link.offsetLeft + "px");
    node.style.setProperty("--pill-y", link.offsetTop + "px");
  }, []);
  const restore = React.useCallback(() => {
    move(rail.current?.querySelector<HTMLElement>('[aria-current="page"]') ?? null);
  }, [move]);
  React.useLayoutEffect(() => {
    const el = rail.current;
    if (!el) return;
    restore();
    const observer = new ResizeObserver(restore);
    observer.observe(el);
    return () => observer.disconnect();
  }, [pathname, restore]);
  function follow(event: React.SyntheticEvent<HTMLElement>) {
    const link = (event.target as HTMLElement).closest("a");
    if (link) move(link);
  }
  return {
    ref: (el: HTMLElement | null) => { rail.current = el; },
    onPointerOver: follow, onPointerDown: follow, onFocus: follow,
    onPointerLeave: restore, onBlur: restore, onPointerCancel: restore,
  };
}

function centerMobileTab(tab: HTMLAnchorElement | null) {
  const rail = tab?.parentElement;
  if (rail && tab) rail.scrollLeft = tab.offsetLeft - (rail.clientWidth - tab.offsetWidth) / 2;
}

function isNavItemActive(pathname: string, item: NavItem): boolean {
  if (item.exact) {
    return pathname === item.href;
  }
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

const SIDEBAR_STORAGE_KEY = "recoveriq-sidebar-collapsed";
const SIDEBAR_CHANGE_EVENT = "recoveriq-sidebar-change";

function subscribeSidebar(onStoreChange: () => void) {
  const handleStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === SIDEBAR_STORAGE_KEY) {
      onStoreChange();
    }
  };
  window.addEventListener("storage", handleStorage);
  window.addEventListener(SIDEBAR_CHANGE_EVENT, onStoreChange);
  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(SIDEBAR_CHANGE_EVENT, onStoreChange);
  };
}

function getSidebarSnapshot(): boolean {
  try {
    return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

function getSidebarServerSnapshot(): boolean {
  return false;
}

const IST_CLOCK_FORMATTER = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Kolkata",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

function getIstWindowSnapshot(): string {
  const now = new Date();
  const formatted = IST_CLOCK_FORMATTER.format(now);
  const hour = Number.parseInt(formatted.slice(0, 2), 10);
  const open = hour >= 8 && hour < 19;
  return `${open ? "open" : "closed"}|${formatted}`;
}

function getIstWindowServerSnapshot(): string {
  return "";
}

function subscribeIstClock(onStoreChange: () => void) {
  const id = window.setInterval(onStoreChange, 30_000);
  return () => window.clearInterval(id);
}

/**
 * Responsive shell:
 * - Desktop: collapsible 240px deep-teal left sidebar with user menu and sign-out at the bottom.
 * - Mobile: scrollable bottom tab bar with safe-area padding and >= 44px tap targets,
 *   plus a compact top bar with direct sign-out (always <= 2 taps).
 */
export function AppShell({
  navItems,
  userName,
  userRoleLabel,
  onSignOut,
  demoMode = false,
  statusSlot,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const sidebar = useNavPill(pathname);
  const mobile = useNavPill(pathname);
  const collapsed = React.useSyncExternalStore(
    subscribeSidebar,
    getSidebarSnapshot,
    getSidebarServerSnapshot
  );
  const windowSnapshot = React.useSyncExternalStore(
    subscribeIstClock,
    getIstWindowSnapshot,
    getIstWindowServerSnapshot
  );
  const [windowState, istTime] = windowSnapshot ? windowSnapshot.split("|") : ["", ""];
  const isWindowOpen = windowState === "open";

  const toggleSidebar = React.useCallback(() => {
    const next = !getSidebarSnapshot();
    try {
      window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
    } catch {
      // Ignore storage write errors
    }
    window.dispatchEvent(new Event(SIDEBAR_CHANGE_EVENT));
  }, []);

  return (
    <div className={cn(styles.staff, "flex min-h-screen bg-background text-foreground")}>
      {/* Desktop sidebar */}
      <aside
        aria-label="Primary navigation"
        className={cn(
          "hidden md:sticky md:top-0 md:h-dvh md:shrink-0 md:overflow-y-auto md:flex md:flex-col md:border-r md:border-sidebar-border md:bg-sidebar md:text-sidebar-foreground transition-[width] duration-150 motion-reduce:transition-none",
          collapsed ? "md:w-18" : "md:w-60"
        )}
      >
        <div className="border-b border-sidebar-border p-1.5">
          <button
            type="button"
            onClick={toggleSidebar}
            aria-expanded={!collapsed}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            data-testid="sidebar-toggle"
            className={cn(
              "flex h-11 w-full cursor-pointer items-center rounded-lg text-left text-sidebar-foreground/80 transition-colors duration-150 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sidebar-ring",
              collapsed ? "justify-center gap-0.5 px-1" : "justify-between px-2"
            )}
          >
            <VaultLogo compact={collapsed} />
            {collapsed ? (
              <ChevronRight className="size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <ChevronLeft className="size-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            )}
          </button>
        </div>

        <nav {...sidebar} className={cn(styles.rail, "flex flex-1 flex-col gap-1.5 px-2 py-5")}>
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = isNavItemActive(pathname, item);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-label={collapsed ? item.label : undefined}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-11 items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sidebar-ring",
                  active
                    ? "text-sidebar-primary font-semibold"
                    : "text-sidebar-foreground/85 hover:text-sidebar-accent-foreground",
                  collapsed && "justify-center px-0"
                )}
              >
                <Icon className="size-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                {!collapsed ? <span className="truncate">{item.label}</span> : null}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-sidebar-border p-3">
          {windowState ? (
            !collapsed ? (
              <div
                data-testid="sidebar-contact-window"
                className="mb-2.5 flex items-center justify-between gap-2 rounded-md border border-sidebar-border bg-sidebar-accent/50 px-2.5 py-1.5 text-caption"
              >
                <span className="inline-flex items-center gap-1.5 font-medium text-sidebar-foreground">
                  <span
                    aria-hidden="true"
                    className={cn(
                      "size-2 shrink-0 rounded-full",
                      isWindowOpen ? "bg-emerald-400" : "bg-amber-400"
                    )}
                  />
                  {isWindowOpen ? "Window Open" : "Window Closed"}
                </span>
                <span className="font-mono tabular-nums text-sidebar-foreground/75">
                  {istTime} IST
                </span>
              </div>
            ) : (
              <div
                data-testid="sidebar-contact-window"
                title={`${isWindowOpen ? "Window Open" : "Window Closed"} · ${istTime} IST`}
                className="mb-2 flex justify-center"
              >
                <span
                  aria-label={`${isWindowOpen ? "Window Open" : "Window Closed"} at ${istTime} IST`}
                  className={cn(
                    "size-2.5 rounded-full",
                    isWindowOpen ? "bg-emerald-400" : "bg-amber-400"
                  )}
                />
              </div>
            )
          ) : null}
          {!collapsed ? (
            <div className="mb-2 flex flex-col gap-1 px-1">
              <div className="flex items-center justify-between gap-2">
                <p className="truncate text-sm font-semibold text-sidebar-foreground">
                  {userName}
                </p>
                {demoMode ? <DemoDataBadge /> : null}
              </div>
              <p className="truncate text-caption text-sidebar-foreground/75">
                {userRoleLabel}
              </p>
            </div>
          ) : null}
          <button
            type="button"
            onClick={onSignOut}
            aria-label="Sign out"
            className={cn(
              "flex min-h-11 w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-sidebar-foreground transition-colors duration-150 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sidebar-ring",
              collapsed && "justify-center px-0"
            )}
          >
            <LogOut className="size-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            {!collapsed ? <span>Sign out</span> : null}
          </button>
        </div>
      </aside>

      {/* Main content area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className={cn(styles.topbar, "sticky top-0 z-20 flex h-14 items-center gap-2 border-b border-border bg-card px-3 md:h-16 md:gap-3 md:bg-background md:px-6")}>
          <div className="mr-auto flex min-w-0 items-center gap-2">
            <span className="inline-flex md:hidden"><VaultLogo /></span>
            <span className="hidden text-xs font-semibold uppercase tracking-[.14em] text-accent lg:inline">Staff portal</span>
            <span className="hidden truncate text-caption text-muted-foreground md:inline">
              <span className="font-medium text-foreground">{userName}</span> · {userRoleLabel}
            </span>
            {demoMode ? <DemoDataBadge /> : null}
          </div>
          {statusSlot}
          <button type="button" onClick={onSignOut} aria-label="Sign out" data-testid="desktop-header-signout"
            className="inline-flex min-h-11 min-w-10 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-full text-sm font-medium hover:bg-secondary md:min-h-9 md:border md:border-border md:bg-card md:px-3">
            <LogOut className="size-4" strokeWidth={1.75} aria-hidden="true" />
            <span className="hidden sm:inline">Sign out</span>
          </button>
        </header>
        <main key={pathname} className="mx-auto w-full max-w-[1200px] flex-1 p-4 pb-24 md:p-6 md:pb-8">
          {children}
        </main>
      </div>

      {/* Mobile bottom tab bar */}
      <nav
        aria-label="Mobile navigation"
        style={{ boxShadow: "var(--shadow-overlay)" }}
        className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        <div {...mobile} className={cn(styles.rail, "flex overflow-x-auto")}>
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = isNavItemActive(pathname, item);
            return (
              <Link
                key={item.href}
                href={item.href}
                ref={active ? centerMobileTab : undefined}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-14 min-w-max flex-1 flex-col items-center justify-center gap-1 px-3 py-1.5 text-[11px] font-medium transition-colors duration-150",
                  active ? "text-primary font-semibold" : "text-muted-foreground"
                )}
              >
                <Icon className="size-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
