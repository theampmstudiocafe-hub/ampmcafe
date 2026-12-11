"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Layers,
  ShieldAlert,
  UserCheck,
  ArrowLeft,
  ExternalLink,
  Calendar,
  UtensilsCrossed,
  IndianRupee,
  Receipt,
  Users,
  UserCog,
  Truck,
  Boxes,
  ChefHat,
  MessageSquareHeart,
  Activity,
  Sliders,
  PanelLeftClose,
  PanelLeftOpen,
  MoreHorizontal,
  Menu as MenuIcon,
  LogOut,
} from "lucide-react";
import { OfflineSyncTray } from "@/components/admin/OfflineSyncTray";
import { Drawer } from "@/components/ui/Drawer";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { performClientLogout } from "@/lib/auth/client-logout";
import {
  type AppRole,
  getRoleLabel,
  getStaffLandingPath,
  isAdminRouteAllowedForRole,
} from "@/lib/auth/roles";

export interface AdminShellUser {
  id: string;
  email: string;
  fullName: string;
  displayName: string;
  role: AppRole;
  roles: AppRole[];
}

const NAV_SECTIONS = [
  {
    title: "Overview & Finance",
    items: [
      { title: "Dashboard", href: "/admin", icon: LayoutDashboard },
      { title: "Financials & P&L", href: "/admin/financials", icon: IndianRupee },
      { title: "Operating Expenses", href: "/admin/expenses", icon: Receipt },
    ],
  },
  {
    title: "Yoga Studio",
    items: [
      { title: "Bookings & Roster", href: "/admin/bookings", icon: Calendar },
      { title: "Members Directory", href: "/admin/members", icon: Users },
      { title: "Class Packs & Pricing", href: "/admin/packs", icon: Layers },
      { title: "Staff & Trainers HR", href: "/admin/staff", icon: UserCog },
    ],
  },
  {
    title: "Café Operations",
    items: [
      { title: "Operations Console", href: "/admin/operations", icon: Activity },
      { title: "Counter POS", href: "/admin/pos", icon: Receipt },
      { title: "Kitchen Display (KDS)", href: "/admin/kds", icon: ChefHat },
      { title: "Dining Tables", href: "/admin/tables", icon: UtensilsCrossed },
      { title: "Suppliers & POs", href: "/admin/suppliers", icon: Truck },
      { title: "Stock & Stocktake", href: "/admin/inventory", icon: Boxes },
      { title: "Kitchen Recipes (BOM)", href: "/admin/recipes", icon: Boxes },
      { title: "Café & Tax Settings", href: "/admin/settings", icon: Sliders },
    ],
  },
  {
    title: "Integrity & Feedback",
    items: [
      { title: "Trial Safeguards", href: "/admin/trials", icon: UserCheck },
      { title: "Moderation Queue", href: "/admin/moderation", icon: ShieldAlert },
      { title: "Customer Feedback", href: "/admin/feedback", icon: MessageSquareHeart },
    ],
  },
];

const MOBILE_TABS = [
  { title: "Overview", href: "/admin", icon: LayoutDashboard },
  { title: "Bookings", href: "/admin/bookings", icon: Calendar },
  { title: "POS", href: "/admin/pos", icon: Receipt },
  { title: "KDS", href: "/admin/kds", icon: ChefHat },
];

export function AdminShell({
  user,
  children,
}: {
  user: AdminShellUser;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [switchingView, setSwitchingView] = useState(false);

  useEffect(() => {
    setMoreOpen(false);
  }, [pathname]);

  const handleViewCustomerSite = async () => {
    setSwitchingView(true);
    try {
      await fetch("/api/auth/view-mode", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "customer" }),
      });
    } finally {
      window.location.assign("/");
    }
  };

  const handleSignOut = async () => {
    setLoggingOut(true);
    await performClientLogout();
    router.push("/login");
    router.refresh();
  };

  const visibleSections = NAV_SECTIONS.map((section) => ({
    ...section,
    items: section.items.filter((item) =>
      isAdminRouteAllowedForRole(user.role, item.href)
    ),
  })).filter((section) => section.items.length > 0);

  const visibleMobileTabs = visibleSections
    .flatMap((s) => s.items)
    .slice(0, 4);

  const effectivePath = pathname === "/" ? getStaffLandingPath(user.role) : pathname;

  const activeItem =
    visibleSections.flatMap((s) => s.items).find((i) => i.href === effectivePath) ||
    visibleSections[0]?.items[0] ||
    NAV_SECTIONS[0].items[0];

  const isMoreActive = !visibleMobileTabs.some((t) => t.href === effectivePath);

  return (
    <div className="min-h-dvh bg-background flex flex-col md:flex-row text-text">
      {/* MOBILE TOP BAR (< 768px) */}
      <header className="md:hidden sticky top-0 z-header pt-safe bg-surface-dark text-background border-b border-surface/10">
        <div className="h-14 px-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <BrandLogo variant="dark" size="sm" className="!h-9 !w-9" />
            <span className="font-heading text-base font-bold text-surface truncate">
              {activeItem.title}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded-brand-xs bg-surface/10 text-accent">
              {getRoleLabel(user.role)}
            </span>
            <button
              type="button"
              onClick={() => setMoreOpen(true)}
              aria-label="Open PMS navigation menu"
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-brand-md text-secondary-soft hover:text-surface hover:bg-surface/10 transition-colors duration-fast"
            >
              <MenuIcon className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>

      {/* DESKTOP COLLAPSIBLE SIDEBAR (>= 768px only) */}
      <aside
        aria-label="PMS Sidebar"
        className={`hidden md:flex flex-col justify-between shrink-0 bg-surface-dark text-background md:h-dvh md:sticky md:top-0 overflow-y-auto border-r border-surface/10 transition-[width] duration-normal ease-studio-out ${
          sidebarCollapsed ? "w-[76px]" : "w-64"
        }`}
      >
        <div>
          {/* Brand + Collapse Toggle */}
          <div className="p-4 border-b border-surface/10 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <BrandLogo variant="dark" size="sm" className="!h-9 !w-9" />
              {!sidebarCollapsed && (
                <div className="min-w-0">
                  <div className="font-heading text-sm font-bold tracking-wide text-surface truncate">
                    THE AM:PM STUDIO
                  </div>
                  <p className="text-[11px] text-accent truncate uppercase font-mono">
                    {user.displayName} • {getRoleLabel(user.role)}
                  </p>
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => setSidebarCollapsed((c) => !c)}
              aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-brand-md text-secondary hover:text-surface hover:bg-surface/10 transition-colors duration-fast shrink-0"
            >
              {sidebarCollapsed ? (
                <PanelLeftOpen className="w-4 h-4" />
              ) : (
                <PanelLeftClose className="w-4 h-4" />
              )}
            </button>
          </div>

          {/* Navigation Sections */}
          <div className="p-2.5 space-y-4">
            {visibleSections.map((section) => (
              <div key={section.title} className="space-y-1">
                {!sidebarCollapsed && (
                  <span className="px-3 text-[10px] uppercase font-bold tracking-wider text-secondary block">
                    {section.title}
                  </span>
                )}
                <nav className="space-y-0.5" aria-label={section.title}>
                  {section.items.map((item) => {
                    const Icon = item.icon;
                    const isActive = effectivePath === item.href;

                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        title={sidebarCollapsed ? item.title : undefined}
                        className={`min-h-[44px] flex items-center gap-2.5 rounded-brand-md text-xs font-medium transition-colors duration-fast ${
                          sidebarCollapsed ? "justify-center px-2" : "px-3"
                        } ${
                          isActive
                            ? "bg-accent text-text font-semibold shadow-brand-xs"
                            : "text-secondary-soft/85 hover:bg-surface/10 hover:text-surface"
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        {!sidebarCollapsed && <span className="truncate">{item.title}</span>}
                      </Link>
                    );
                  })}
                </nav>
              </div>
            ))}
          </div>
        </div>

        {/* Bottom Sidebar Links */}
        <div className="p-3 border-t border-surface/10 space-y-1">
          <button
            type="button"
            disabled={switchingView}
            onClick={handleViewCustomerSite}
            title={sidebarCollapsed ? "View customer site" : undefined}
            className={`w-full min-h-[44px] flex items-center gap-2.5 rounded-brand-md text-xs text-secondary-soft/85 hover:text-surface hover:bg-surface/10 transition-colors duration-fast disabled:opacity-50 ${
              sidebarCollapsed ? "justify-center px-2" : "px-3"
            }`}
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            {!sidebarCollapsed && <span>{switchingView ? "Switching..." : "View customer site"}</span>}
          </button>
          <Link
            href="/dashboard"
            title={sidebarCollapsed ? "Member Dashboard" : undefined}
            className={`min-h-[44px] flex items-center gap-2.5 rounded-brand-md text-xs text-secondary-soft/85 hover:text-surface hover:bg-surface/10 transition-colors duration-fast ${
              sidebarCollapsed ? "justify-center px-2" : "px-3"
            }`}
          >
            <ExternalLink className="w-4 h-4 shrink-0" />
            {!sidebarCollapsed && <span>Member Dashboard</span>}
          </Link>
          <button
            type="button"
            disabled={loggingOut}
            onClick={handleSignOut}
            title={sidebarCollapsed ? "Sign Out" : undefined}
            className={`w-full min-h-[44px] flex items-center gap-2.5 rounded-brand-md text-xs text-error-soft hover:text-surface hover:bg-error/25 transition-colors duration-fast disabled:opacity-50 ${
              sidebarCollapsed ? "justify-center px-2" : "px-3"
            }`}
          >
            <LogOut className="w-4 h-4 shrink-0" />
            {!sidebarCollapsed && <span>{loggingOut ? "Signing Out..." : "Sign Out"}</span>}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Desktop Shell Header with View Customer Site toggle */}
        <div className="hidden md:flex items-center justify-between px-6 lg:px-8 h-14 bg-surface border-b border-border-subtle shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="font-heading text-base font-bold text-text truncate">
              {activeItem.title}
            </span>
            <span className="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded-brand-xs bg-surface-muted text-muted">
              {getRoleLabel(user.role)}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={switchingView}
              onClick={handleViewCustomerSite}
              className="min-h-[44px] px-3.5 py-2 rounded-brand-md border border-border bg-background hover:bg-surface-muted text-xs font-semibold text-text flex items-center gap-2 transition-colors duration-fast disabled:opacity-50"
            >
              <ExternalLink className="w-3.5 h-3.5 text-primary" />
              <span>{switchingView ? "Opening..." : "View customer site"}</span>
            </button>
          </div>
        </div>
        <main className="flex-1 min-w-0 p-4 sm:p-6 md:p-8 pb-24 md:pb-10 overflow-x-clip">
          <div className="max-w-6xl mx-auto">{children}</div>
        </main>
      </div>

      {/* MOBILE BOTTOM TAB BAR (< 768px): 4 core tabs + More sheet */}
      <nav
        aria-label="Mobile PMS tabs"
        className="md:hidden fixed bottom-0 inset-x-0 z-header bg-surface-dark/95 backdrop-blur-md text-secondary-soft border-t border-surface/10 pb-safe"
      >
        <div className="flex items-stretch h-16">
          {visibleMobileTabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = effectivePath === tab.href;
            return (
              <Link
                key={tab.href}
                href={tab.href}
                className={`flex-1 min-h-[44px] flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors duration-fast ${
                  isActive ? "text-accent font-semibold" : "text-secondary hover:text-surface"
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="leading-none truncate max-w-[76px]">{tab.title}</span>
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            aria-label="Open more PMS sections"
            aria-expanded={moreOpen}
            className={`flex-1 min-h-[44px] flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors duration-fast ${
              moreOpen || isMoreActive ? "text-accent font-semibold" : "text-secondary hover:text-surface"
            }`}
          >
            <MoreHorizontal className="w-5 h-5" />
            <span className="leading-none">More</span>
          </button>
        </div>
      </nav>

      {/* MOBILE "MORE" BOTTOM SHEET */}
      <Drawer
        open={moreOpen}
        onClose={() => setMoreOpen(false)}
        side="bottom"
        dark
        title="THE AM:PM PMS"
        subtitle={`${user.fullName} • ${getRoleLabel(user.role)}`}
        footer={
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={switchingView}
                onClick={handleViewCustomerSite}
                className="min-h-[44px] flex items-center justify-center gap-2 rounded-brand-md bg-surface/10 hover:bg-surface/15 text-xs font-semibold text-surface transition-colors duration-fast disabled:opacity-50"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>View customer site</span>
              </button>
              <Link
                href="/dashboard"
                className="min-h-[44px] flex items-center justify-center gap-2 rounded-brand-md bg-surface/10 hover:bg-surface/15 text-xs font-semibold text-surface transition-colors duration-fast"
              >
                <ExternalLink className="w-4 h-4" />
                <span>Member View</span>
              </Link>
            </div>
            <button
              type="button"
              disabled={loggingOut}
              onClick={handleSignOut}
              className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-brand-md bg-error/25 hover:bg-error/35 text-xs font-semibold text-error-soft transition-colors duration-fast"
            >
              <LogOut className="w-4 h-4" />
              <span>{loggingOut ? "Signing Out..." : "Sign Out"}</span>
            </button>
          </div>
        }
      >
        <div className="space-y-5">
          {visibleSections.map((section) => (
            <div key={section.title} className="space-y-1.5">
              <div className="text-[11px] uppercase font-bold tracking-wider text-secondary px-1">
                {section.title}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {section.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = effectivePath === item.href;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={`min-h-[44px] flex items-center gap-3 px-3.5 py-2.5 rounded-brand-md text-sm font-medium transition-colors duration-fast ${
                        isActive
                          ? "bg-accent text-text font-semibold"
                          : "bg-surface/5 text-secondary-soft hover:bg-surface/10"
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{item.title}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </Drawer>

      {/* Persistent Offline Sync Tray */}
      <OfflineSyncTray />
    </div>
  );
}
