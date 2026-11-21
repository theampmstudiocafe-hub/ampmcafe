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
import { performClientLogout } from "@/lib/auth/client-logout";
import { type AppRole, getStaffLandingPath } from "@/lib/auth/roles";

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

  const effectivePath = pathname === "/" ? getStaffLandingPath(user.role) : pathname;

  const activeItem =
    NAV_SECTIONS.flatMap((s) => s.items).find((i) => i.href === effectivePath) ||
    NAV_SECTIONS[0].items[0];

  const isMoreActive = !MOBILE_TABS.some((t) => t.href === effectivePath);

  return (
    <div className="min-h-dvh bg-stone-100 flex flex-col md:flex-row text-studio-slate">
      {/* MOBILE TOP BAR (< 768px) */}
      <header className="md:hidden sticky top-0 z-header pt-safe bg-studio-slate-dark text-stone-100 border-b border-white/10">
        <div className="h-14 px-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="px-2 py-1 rounded-studio-sm bg-amber-500 text-stone-950 font-mono font-bold text-xs shrink-0">
              AM:PM
            </span>
            <span className="font-serif text-base font-semibold text-white truncate">
              {activeItem.title}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded bg-white/10 text-amber-300">
              {user.role.replace("_", " ")}
            </span>
            <button
              type="button"
              onClick={() => setMoreOpen(true)}
              aria-label="Open PMS navigation menu"
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-studio-md text-stone-200 hover:text-white hover:bg-white/10 transition-colors duration-fast"
            >
              <MenuIcon className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>

      {/* DESKTOP COLLAPSIBLE SIDEBAR (>= 768px only) */}
      <aside
        aria-label="PMS Sidebar"
        className={`hidden md:flex flex-col justify-between shrink-0 bg-studio-slate-dark text-stone-100 md:h-dvh md:sticky md:top-0 overflow-y-auto border-r border-white/10 transition-[width] duration-normal ease-studio-out ${
          sidebarCollapsed ? "w-[76px]" : "w-64"
        }`}
      >
        <div>
          {/* Brand + Collapse Toggle */}
          <div className="p-4 border-b border-white/10 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="px-2 py-1 rounded-studio-sm bg-amber-500 text-stone-950 font-mono font-bold text-xs shadow shrink-0">
                AM:PM
              </div>
              {!sidebarCollapsed && (
                <div className="min-w-0">
                  <div className="font-serif text-sm font-semibold tracking-wide text-white truncate">
                    THE AM:PM STUDIO
                  </div>
                  <p className="text-[11px] text-amber-300/90 truncate uppercase font-mono">
                    {user.displayName} • {user.role.replace("_", " ")}
                  </p>
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => setSidebarCollapsed((c) => !c)}
              aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-studio-md text-stone-400 hover:text-white hover:bg-white/10 transition-colors duration-fast shrink-0"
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
            {NAV_SECTIONS.map((section) => (
              <div key={section.title} className="space-y-1">
                {!sidebarCollapsed && (
                  <span className="px-3 text-[10px] uppercase font-bold tracking-wider text-stone-400 block">
                    {section.title}
                  </span>
                )}
                <nav className="space-y-0.5" aria-label={section.title}>
                  {section.items.map((item) => {
                    const Icon = item.icon;
                    const isActive = pathname === item.href;

                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        title={sidebarCollapsed ? item.title : undefined}
                        className={`min-h-[44px] flex items-center gap-2.5 rounded-studio-md text-xs font-medium transition-colors duration-fast ${
                          sidebarCollapsed ? "justify-center px-2" : "px-3"
                        } ${
                          isActive
                            ? "bg-amber-500 text-stone-950 font-semibold shadow-studio-xs"
                            : "text-stone-300 hover:bg-white/10 hover:text-white"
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
        <div className="p-3 border-t border-white/10 space-y-1">
          <button
            type="button"
            disabled={switchingView}
            onClick={handleViewCustomerSite}
            title={sidebarCollapsed ? "View customer site" : undefined}
            className={`w-full min-h-[44px] flex items-center gap-2.5 rounded-studio-md text-xs text-stone-300 hover:text-white hover:bg-white/10 transition-colors duration-fast disabled:opacity-50 ${
              sidebarCollapsed ? "justify-center px-2" : "px-3"
            }`}
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            {!sidebarCollapsed && <span>{switchingView ? "Switching..." : "View customer site"}</span>}
          </button>
          <Link
            href="/dashboard"
            title={sidebarCollapsed ? "Member Dashboard" : undefined}
            className={`min-h-[44px] flex items-center gap-2.5 rounded-studio-md text-xs text-stone-300 hover:text-white hover:bg-white/10 transition-colors duration-fast ${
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
            className={`w-full min-h-[44px] flex items-center gap-2.5 rounded-studio-md text-xs text-red-300 hover:text-red-200 hover:bg-red-500/15 transition-colors duration-fast disabled:opacity-50 ${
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
        <div className="hidden md:flex items-center justify-between px-6 lg:px-8 h-14 bg-white border-b border-stone-200/80 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="font-serif text-base font-semibold text-studio-slate truncate">
              {activeItem.title}
            </span>
            <span className="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded bg-stone-100 text-stone-600">
              {user.role.replace("_", " ")}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={switchingView}
              onClick={handleViewCustomerSite}
              className="min-h-[44px] px-3.5 py-2 rounded-studio-md border border-stone-200 bg-stone-50 hover:bg-stone-100 text-xs font-semibold text-studio-slate flex items-center gap-2 transition-colors duration-fast disabled:opacity-50"
            >
              <ExternalLink className="w-3.5 h-3.5 text-studio-terracotta" />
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
        className="md:hidden fixed bottom-0 inset-x-0 z-header bg-studio-slate-dark/95 backdrop-blur-md text-stone-300 border-t border-white/10 pb-safe"
      >
        <div className="grid grid-cols-5 h-16">
          {MOBILE_TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = pathname === tab.href;
            return (
              <Link
                key={tab.href}
                href={tab.href}
                className={`min-h-[44px] flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors duration-fast ${
                  isActive ? "text-amber-400 font-semibold" : "text-stone-400 hover:text-white"
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="leading-none">{tab.title}</span>
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            aria-label="Open more PMS sections"
            aria-expanded={moreOpen}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors duration-fast ${
              moreOpen || isMoreActive ? "text-amber-400 font-semibold" : "text-stone-400 hover:text-white"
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
        subtitle={`${user.fullName} • ${user.role.replace("_", " ")}`}
        footer={
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={switchingView}
                onClick={handleViewCustomerSite}
                className="min-h-[44px] flex items-center justify-center gap-2 rounded-studio-md bg-white/10 hover:bg-white/15 text-xs font-semibold text-white transition-colors duration-fast disabled:opacity-50"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>View customer site</span>
              </button>
              <Link
                href="/dashboard"
                className="min-h-[44px] flex items-center justify-center gap-2 rounded-studio-md bg-white/10 hover:bg-white/15 text-xs font-semibold text-white transition-colors duration-fast"
              >
                <ExternalLink className="w-4 h-4" />
                <span>Member View</span>
              </Link>
            </div>
            <button
              type="button"
              disabled={loggingOut}
              onClick={handleSignOut}
              className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-studio-md bg-red-500/20 hover:bg-red-500/30 text-xs font-semibold text-red-200 transition-colors duration-fast"
            >
              <LogOut className="w-4 h-4" />
              <span>{loggingOut ? "Signing Out..." : "Sign Out"}</span>
            </button>
          </div>
        }
      >
        <div className="space-y-5">
          {NAV_SECTIONS.map((section) => (
            <div key={section.title} className="space-y-1.5">
              <div className="text-[11px] uppercase font-bold tracking-wider text-stone-400 px-1">
                {section.title}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {section.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = pathname === item.href;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={`min-h-[44px] flex items-center gap-3 px-3.5 py-2.5 rounded-studio-md text-sm font-medium transition-colors duration-fast ${
                        isActive
                          ? "bg-amber-500 text-stone-950 font-semibold"
                          : "bg-white/5 text-stone-200 hover:bg-white/10"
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
