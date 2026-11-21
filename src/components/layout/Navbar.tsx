"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ChevronDown,
  Menu as MenuIcon,
  Calendar,
  User,
  LayoutDashboard,
} from "lucide-react";
import { Drawer } from "@/components/ui/Drawer";
import { isStaffRole } from "@/lib/auth/roles";

interface DropdownItem {
  label: string;
  href: string;
  desc: string;
  external?: boolean;
}

interface NavLinkItem {
  title: string;
  href: string;
  dropdown: DropdownItem[];
}

const NAV_LINKS: NavLinkItem[] = [
  {
    title: "About",
    href: "/about",
    dropdown: [
      { label: "Our Story & Space", href: "/about", desc: "Mindful architecture in Koregaon Park" },
      { label: "Our Philosophy", href: "/about", desc: "AM energy meets PM stillness" },
    ],
  },
  {
    title: "Menu",
    href: "/menu",
    dropdown: [
      { label: "Nourish Bowls & Food", href: "/menu", desc: "Organic quinoa, sourdough & greens" },
      { label: "Elixirs & Beverages", href: "/menu", desc: "Ceremonial matcha & turmeric tonics" },
      { label: "Guilt-Free Desserts", href: "/menu", desc: "Raw cacao, dates & cardamom chia" },
    ],
  },
  {
    title: "Trainers",
    href: "/trainers",
    dropdown: [
      { label: "Meet the Teachers", href: "/trainers", desc: "Traditional Mysore, Vinyasa & Yin guides" },
      { label: "1-on-1 Instruction", href: "/book", desc: "Personalized alignment & breathwork" },
    ],
  },
  {
    title: "Events",
    href: "/events",
    dropdown: [
      { label: "Sound Healing Baths", href: "/events", desc: "Quartz bowls & gong meditations" },
      { label: "Weekend Masterclasses", href: "/events", desc: "Pranayama, inversions & anatomy" },
    ],
  },
  {
    title: "Community",
    href: "/community",
    dropdown: [
      { label: "Member Group Chat", href: "/community", desc: "Connect with Pune yoga practitioners" },
      { label: "Shala Announcements", href: "/community", desc: "Teacher & schedule updates" },
    ],
  },
  {
    title: "Contact",
    href: "/contact",
    dropdown: [
      { label: "Koregaon Park Shala", href: "/contact", desc: "Lane 6, South Main Road, Pune" },
      { label: "Directions & Parking", href: "/contact", desc: "Valet & bicycle parking" },
    ],
  },
];

export function Navbar() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [activeDropdown, setActiveDropdown] = useState<string | null>(null);
  const [user, setUser] = useState<{ displayName?: string; role?: string; roles?: string[] } | null>(null);
  const [returningToPms, setReturningToPms] = useState(false);

  const userIsStaff = Boolean(user && isStaffRole(user.roles || user.role));

  const handleBackToDashboard = async () => {
    setReturningToPms(true);
    try {
      await fetch("/api/auth/view-mode", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "pms" }),
      });
    } finally {
      window.location.assign("/");
    }
  };

  useEffect(() => {
    async function checkUser() {
      try {
        const res = await fetch("/api/auth/me");
        const data = await res.json();
        if (data.authenticated && data.user) {
          setUser(data.user);
        }
      } catch {
        // Unauthenticated visitor
      }
    }
    checkUser();
  }, []);

  useEffect(() => {
    setMobileOpen(false);
    setActiveDropdown(null);
  }, [pathname]);

  return (
    <>
      <header className="sticky top-0 z-header pt-safe bg-studio-linen/95 backdrop-blur-md border-b border-studio-linen-border">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between gap-2 sm:gap-3 h-16 lg:h-20">
            {/* 1. BRAND IDENTITY */}
            <Link
              href="/"
              className="flex items-center gap-2 sm:gap-3 min-h-[44px] min-w-0 shrink group"
            >
              <span className="px-2 py-1 sm:px-2.5 sm:py-1.5 rounded-studio-md bg-studio-slate-dark text-amber-300 font-mono text-[11px] sm:text-xs font-bold tracking-wider shadow-studio-xs group-hover:bg-studio-terracotta group-hover:text-white transition-colors duration-fast shrink-0">
                AM:PM
              </span>
              <span className="min-w-0">
                <span className="block text-[13px] sm:text-base lg:text-lg font-serif font-bold text-studio-slate tracking-tight leading-none whitespace-nowrap truncate group-hover:text-studio-terracotta transition-colors duration-fast">
                  THE AM:PM STUDIO
                </span>
                <span className="block text-[9px] tracking-[0.14em] sm:tracking-[0.18em] uppercase font-semibold text-studio-sage mt-0.5 whitespace-nowrap truncate">
                  YOGA &amp; CAFÉ • PUNE
                </span>
              </span>
            </Link>

            {/* 2. DESKTOP NAVIGATION (>= 1024px) */}
            <nav aria-label="Primary" className="hidden lg:flex items-center gap-1">
              {NAV_LINKS.map((item) => (
                <div
                  key={item.title}
                  className="relative"
                  onMouseEnter={() => setActiveDropdown(item.title)}
                  onMouseLeave={() => setActiveDropdown(null)}
                >
                  <Link
                    href={item.href}
                    className={`min-h-[44px] px-3 py-2 rounded-studio-sm text-xs font-semibold uppercase tracking-wider flex items-center gap-1 whitespace-nowrap transition-colors duration-fast ${
                      pathname === item.href
                        ? "text-studio-terracotta"
                        : "text-studio-slate hover:text-studio-terracotta hover:bg-studio-linen-dark/60"
                    }`}
                  >
                    <span>{item.title}</span>
                    <ChevronDown className="w-3.5 h-3.5 opacity-60" />
                  </Link>

                  {activeDropdown === item.title && (
                    <div className="absolute top-full left-0 w-64 pt-2 studio-drop-in">
                      <div className="bg-white rounded-studio-lg shadow-studio-lg border border-studio-linen-border p-2 space-y-1">
                        {item.dropdown.map((sub) => (
                          <Link
                            key={sub.label}
                            href={sub.href}
                            target={sub.external ? "_blank" : undefined}
                            rel={sub.external ? "noreferrer" : undefined}
                            className="block p-2.5 rounded-studio-md hover:bg-studio-linen transition-colors duration-fast group"
                          >
                            <div className="text-xs font-semibold text-studio-slate group-hover:text-studio-terracotta transition-colors duration-fast">
                              {sub.label}
                            </div>
                            <div className="text-[11px] text-studio-slate-light mt-0.5 line-clamp-1">
                              {sub.desc}
                            </div>
                          </Link>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </nav>

            {/* 3. DESKTOP ACTIONS (>= 1024px) */}
            <div className="hidden lg:flex items-center gap-2.5 shrink-0">
              {userIsStaff ? (
                <button
                  type="button"
                  disabled={returningToPms}
                  onClick={handleBackToDashboard}
                  className="min-h-[44px] flex items-center gap-1.5 px-3.5 py-2 rounded-studio-md bg-studio-slate-dark text-amber-300 hover:bg-studio-slate text-xs font-semibold transition-colors duration-fast whitespace-nowrap disabled:opacity-50"
                >
                  <LayoutDashboard className="w-4 h-4 shrink-0" />
                  <span>{returningToPms ? "Opening..." : "Back to dashboard"}</span>
                </button>
              ) : user ? (
                <Link
                  href="/dashboard"
                  className="min-h-[44px] flex items-center gap-1.5 px-3 py-2 rounded-studio-md text-xs font-semibold text-studio-slate hover:bg-studio-linen-dark/60 transition-colors duration-fast whitespace-nowrap"
                >
                  <User className="w-4 h-4 text-studio-sage shrink-0" />
                  <span className="max-w-[120px] truncate">{user.displayName || "Member"}</span>
                </Link>
              ) : null}

              <Link
                href="/book"
                className="min-h-[44px] px-5 py-2.5 bg-studio-terracotta hover:bg-studio-terracotta-hover text-white text-xs font-bold uppercase tracking-wider rounded-studio-md shadow-studio-xs flex items-center gap-2 whitespace-nowrap transition-transform duration-fast ease-studio-out active:scale-[0.98]"
              >
                <Calendar className="w-4 h-4 shrink-0" />
                <span>Book Now</span>
              </Link>
            </div>

            {/* 4. MOBILE & TABLET ACTIONS (< 1024px — fixes 640-1023px blackout) */}
            <div className="flex lg:hidden items-center gap-1.5 sm:gap-2 shrink-0">
              <Link
                href="/book"
                className="min-h-[44px] px-2.5 sm:px-4 py-2 bg-studio-terracotta hover:bg-studio-terracotta-hover text-white text-[11px] sm:text-xs font-bold uppercase tracking-wider rounded-studio-md shadow-studio-xs flex items-center justify-center whitespace-nowrap transition-transform duration-fast active:scale-[0.98]"
              >
                Book Now
              </Link>
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-label="Open navigation menu"
                aria-expanded={mobileOpen}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center text-studio-slate hover:bg-studio-linen-dark/70 rounded-studio-md transition-colors duration-fast"
              >
                <MenuIcon className="w-6 h-6" />
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Slide-in Mobile & Tablet Navigation Drawer (not full-screen, swipe & tap-outside to close, scroll locked) */}
      <Drawer
        open={mobileOpen}
        onClose={() => setMobileOpen(false)}
        side="right"
        title="THE AM:PM STUDIO"
        subtitle="Koregaon Park • Yoga & Café"
        footer={
          <div className="flex flex-col gap-2.5">
            <Link
              href="/book"
              className="min-h-[44px] w-full flex items-center justify-center gap-2 bg-studio-terracotta hover:bg-studio-terracotta-hover text-white text-xs font-bold uppercase tracking-wider rounded-studio-md shadow-studio-xs transition-transform duration-fast active:scale-[0.98]"
            >
              <Calendar className="w-4 h-4" />
              <span>Book Now • Reserve Mat</span>
            </Link>
            {userIsStaff ? (
              <button
                type="button"
                disabled={returningToPms}
                onClick={handleBackToDashboard}
                className="min-h-[44px] w-full flex items-center justify-center gap-2 bg-studio-slate-dark text-amber-300 text-xs font-semibold rounded-studio-md hover:bg-studio-slate transition-colors duration-fast disabled:opacity-50"
              >
                <LayoutDashboard className="w-4 h-4" />
                <span>{returningToPms ? "Opening..." : "Back to dashboard"}</span>
              </button>
            ) : user ? (
              <Link
                href="/dashboard"
                className="min-h-[44px] w-full flex items-center justify-center gap-2 bg-white border border-studio-linen-border text-studio-slate text-xs font-semibold rounded-studio-md hover:bg-studio-linen transition-colors duration-fast"
              >
                <User className="w-4 h-4 text-studio-sage" />
                <span>Member Dashboard</span>
              </Link>
            ) : (
              <Link
                href="/login"
                className="min-h-[44px] w-full flex items-center justify-center bg-white border border-studio-linen-border text-studio-slate text-xs font-semibold rounded-studio-md hover:bg-studio-linen transition-colors duration-fast"
              >
                Member Login
              </Link>
            )}
          </div>
        }
      >
        <nav aria-label="Mobile navigation" className="divide-y divide-studio-linen-border/70">
          {NAV_LINKS.map((item) => {
            const isActive = pathname === item.href;
            return (
              <div key={item.title} className="py-2">
                <Link
                  href={item.href}
                  className={`min-h-[44px] flex items-center justify-between px-2 rounded-studio-sm font-semibold text-base transition-colors duration-fast ${
                    isActive
                      ? "text-studio-terracotta bg-studio-terracotta-light/60"
                      : "text-studio-slate hover:text-studio-terracotta hover:bg-studio-linen"
                  }`}
                >
                  <span>{item.title}</span>
                </Link>
                <div className="pl-3 mt-0.5 space-y-0.5">
                  {item.dropdown.map((sub) => (
                    <Link
                      key={sub.label}
                      href={sub.href}
                      className="min-h-[44px] flex items-center px-2 text-sm text-studio-slate-light hover:text-studio-terracotta rounded-studio-sm transition-colors duration-fast"
                    >
                      {sub.label}
                    </Link>
                  ))}
                </div>
              </div>
            );
          })}
          <div className="py-2">
            <Link
              href="/packs"
              className="min-h-[44px] flex items-center px-2 rounded-studio-sm font-semibold text-base text-studio-slate hover:text-studio-terracotta hover:bg-studio-linen transition-colors duration-fast"
            >
              Class Packs &amp; Pricing
            </Link>
          </div>
        </nav>
      </Drawer>
    </>
  );
}
