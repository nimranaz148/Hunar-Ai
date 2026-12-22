"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Calendar,
  Sparkles,
  BarChart3,
  Users,
  Settings,
  ClipboardList,
  Briefcase,
  Package,
  Clock,
  DollarSign,
  FileText,
  Flag,
  ShieldCheck,
  User,
  UserCheck,
  CreditCard,
  Bell,
  MessageSquare,
  Inbox,
  AlertTriangle,
  Radio,
  LifeBuoy,
  ShoppingBag,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { UserRole } from "@/lib/permissions";

export interface NavItem {
  label: string;
  href: string;
  icon: React.ReactNode;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

const icon = (Icon: React.ComponentType<{ className?: string }>) => <Icon className="h-4 w-4" />;

/** Sidebar structure. Same destinations as before, grouped by what the person is doing. */
export function getNavGroupsForRole(role: UserRole): NavGroup[] {
  switch (role) {
    case "entrepreneur":
      return [
        {
          label: "Workspace",
          items: [
            { label: "Today", href: "/dashboard", icon: icon(LayoutDashboard) },
            { label: "My Business", href: "/business", icon: icon(Briefcase) },
            { label: "Products", href: "/products", icon: icon(Package) },
            { label: "Orders & Sales", href: "/orders", icon: icon(ShoppingBag) },
          ],
        },
        {
          label: "Plan & Validate",
          items: [
            { label: "AI Onboarding", href: "/onboarding", icon: icon(Sparkles) },
            { label: "Idea Validation", href: "/validation", icon: icon(ShieldCheck) },
            { label: "Pricing & Margin", href: "/pricing", icon: icon(DollarSign) },
            { label: "Launch Plan", href: "/plan", icon: icon(ClipboardList) },
          ],
        },
        {
          label: "Grow",
          items: [
            { label: "Content Calendar", href: "/content", icon: icon(Calendar) },
            { label: "Performance", href: "/metrics", icon: icon(BarChart3) },
          ],
        },
        {
          label: "Support",
          items: [
            { label: "Hunar Guide", href: "/guide", icon: icon(Sparkles) },
            { label: "Messages", href: "/messages", icon: icon(MessageSquare) },
            { label: "Mentors", href: "/mentors", icon: icon(Users) },
            { label: "Notifications", href: "/notifications", icon: icon(Bell) },
          ],
        },
      ];

    case "mentor":
      return [
        {
          label: "Workspace",
          items: [
            { label: "Dashboard", href: "/mentor", icon: icon(LayoutDashboard) },
            { label: "My Profile", href: "/mentor/profile", icon: icon(User) },
            { label: "My Services", href: "/mentor/services", icon: icon(Briefcase) },
            { label: "Availability", href: "/mentor/availability", icon: icon(Clock) },
          ],
        },
        {
          label: "Clients",
          items: [
            { label: "Mentees", href: "/mentor/mentees", icon: icon(Users) },
            { label: "Earnings", href: "/mentor/earnings", icon: icon(DollarSign) },
          ],
        },
        {
          label: "Support",
          items: [
            { label: "Messages", href: "/messages", icon: icon(MessageSquare) },
            { label: "Notifications", href: "/notifications", icon: icon(Bell) },
          ],
        },
      ];

    case "super_admin":
      return [
        {
          label: "Overview",
          items: [
            { label: "Overview", href: "/admin", icon: icon(LayoutDashboard) },
            { label: "User Management", href: "/admin/users", icon: icon(Users) },
            { label: "Mentor Approvals", href: "/admin/mentors", icon: icon(UserCheck) },
            { label: "Payments", href: "/admin/payments", icon: icon(CreditCard) },
          ],
        },
        {
          label: "Operations",
          items: [
            { label: "Agent Explorer", href: "/admin/runs", icon: icon(Sparkles) },
            { label: "Cohort Monitoring", href: "/admin/cohort", icon: icon(ClipboardList) },
            { label: "Usage Stats", href: "/admin/usage", icon: icon(BarChart3) },
            { label: "Support Inbox", href: "/admin/inbox", icon: icon(Inbox) },
            { label: "Chat Reports", href: "/admin/reports", icon: icon(AlertTriangle) },
            { label: "Broadcast", href: "/admin/broadcast", icon: icon(Radio) },
          ],
        },
        {
          label: "Governance",
          items: [
            { label: "Audit Log", href: "/admin/audit", icon: icon(FileText) },
            { label: "Feature Flags", href: "/admin/feature-flags", icon: icon(Flag) },
            { label: "System Settings", href: "/admin/settings", icon: icon(Settings) },
            { label: "Messages", href: "/messages", icon: icon(MessageSquare) },
            { label: "Notifications", href: "/notifications", icon: icon(Bell) },
          ],
        },
      ];

    default:
      return [];
  }
}

/**
 * The one nav item to highlight: the longest href that is the path or a parent of it.
 * "/mentor" must not light up on "/mentor/earnings", which has its own item.
 */
export function getActiveHref(pathname: string | null, role: UserRole): string | null {
  if (!pathname) return null;
  let best: string | null = null;
  for (const { href } of getNavItemsForRole(role)) {
    const matches = pathname === href || pathname.startsWith(`${href}/`);
    if (matches && (best === null || href.length > best.length)) best = href;
  }
  return best;
}

/** Flat list, kept for the mobile bottom nav and the command palette. */
export function getNavItemsForRole(role: UserRole): NavItem[] {
  return getNavGroupsForRole(role).flatMap((g) => g.items);
}

export interface SidebarProps {
  role: UserRole;
  userName?: string;
  onLogout?: () => void;
  className?: string;
}

function subscribeToStorage(onChange: () => void) {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}

/** Name of the signed-in user saved at login, or null (also on the server). */
function readStoredUserName(): string | null {
  try {
    const stored = localStorage.getItem("user");
    return stored ? (JSON.parse(stored).name ?? null) : null;
  } catch {
    // Ignore JSON parse errors
    return null;
  }
}

export function Sidebar({ role, userName, onLogout, className }: SidebarProps) {
  const pathname = usePathname();
  const groups = getNavGroupsForRole(role);
  const activeHref = getActiveHref(pathname, role);
  const roleLabel = (role ?? "entrepreneur").replace("_", " ");
  const storedName = React.useSyncExternalStore(subscribeToStorage, readStoredUserName, () => null);
  const displayName = userName || storedName || "User";

  const handleLogout = () => {
    if (onLogout) {
      onLogout();
      return;
    }
    if (typeof window !== "undefined") {
      localStorage.removeItem("access_token");
      localStorage.removeItem("user");
      document.cookie = "access_token=; path=/; max-age=0; SameSite=Lax";
      window.location.href = "/login";
    }
  };

  return (
    <aside
      className={cn(
        "on-dark fixed inset-y-0 left-0 z-30 hidden w-[var(--layout-sidebar)] select-none flex-col bg-[var(--color-plum)] text-[var(--color-cream)] lg:flex",
        className,
      )}
    >
      <div className="flex h-[var(--layout-topbar)] items-center px-6 pt-3">
        <Link href="/" aria-label="Hunar home" className="font-display text-[2.1rem] leading-none tracking-[0.02em]">
          HUNAR<span className="text-[var(--color-marigold)]">.</span>
        </Link>
      </div>

      <nav aria-label="Main" className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
        {groups.map((g) => (
          <div key={g.label}>
            <p className="font-label px-3 pb-1.5 text-xs tracking-[0.14em] text-[var(--color-lilac)]">{g.label}</p>
            <ul className="space-y-0.5">
              {g.items.map((item) => {
                const isActive = item.href === activeHref;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={isActive ? "page" : undefined}
                      className={cn(
                        "font-label relative flex min-h-10 items-center gap-3 rounded-[var(--radius-md)] px-3 text-[1.0625rem] transition-colors duration-150",
                        isActive
                          ? "bg-[var(--color-cream)] text-[var(--color-ink)]"
                          : "text-[var(--color-cream)] hover:bg-[var(--color-violet)]",
                      )}
                    >
                      {isActive && <span aria-hidden className="absolute -left-3 h-6 w-1.5 rounded-r-full bg-[var(--color-marigold)]" />}
                      <span className={cn(isActive ? "text-[var(--color-violet)]" : "text-[var(--color-lilac)]")}>{item.icon}</span>
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="px-3 pb-1">
        <Link
          href="/messages?support=1"
          className="font-label flex w-full items-center justify-center gap-2 rounded-[var(--radius-md)] border border-[var(--color-lilac)]/30 px-3 py-2 text-xs text-[var(--color-cream)] transition-colors hover:bg-[var(--color-violet)] hover:text-white"
        >
          <LifeBuoy className="h-4 w-4 text-[var(--color-marigold)]" />
          <span>Contact Hunar support</span>
        </Link>
      </div>

      <div className="p-3">
        <div className="flex items-center gap-3 rounded-[var(--radius-md)] bg-[var(--color-ink)] p-3">
          <span aria-hidden className="font-display grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[var(--color-marigold)] text-lg text-[var(--color-ink)]">
            {(displayName || "U").trim().charAt(0).toUpperCase()}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{displayName}</p>
            <p className="font-label text-xs capitalize text-[var(--color-lilac)]">{roleLabel}</p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="font-label text-xs text-[var(--color-cream)] underline-offset-4 hover:text-[var(--color-marigold)] hover:underline"
          >
            Logout
          </button>
        </div>
      </div>
    </aside>
  );
}
