"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  Calendar,
  Sparkles,
  ArrowRight,
  User,
  Coffee,
  CheckCircle2,
  Play,
  MapPin,
  ShieldCheck,
  Clock,
} from "lucide-react";
import { Skeleton } from "@/components/ui/Skeleton";

const FEATURED_TRAINERS = [
  {
    name: "Ananya Kulkarni",
    slug: "ananya-kulkarni",
    specialty: "Vinyasa Flow & Alignment",
    story: "10+ years exploring yogic anatomy, breath-led movement, and mindful transitions.",
    img: "https://images.unsplash.com/photo-1594381898411-846e7d193883?q=80&w=640&auto=format&fit=crop",
  },
  {
    name: "Rohan Deshmukh",
    slug: "rohan-deshmukh",
    specialty: "Ashtanga & Pranayama",
    story: "Traditional Mysore discipline paired with grounded pranayama and bandha work.",
    img: "https://images.unsplash.com/photo-1506126613408-eca07ce68773?q=80&w=640&auto=format&fit=crop",
  },
  {
    name: "Maya Shenoy",
    slug: "maya-shenoy",
    specialty: "Yin Yoga & Sound Bath",
    story: "Quartz singing bowls, gongs, and deep restorative nervous-system release.",
    img: "https://images.unsplash.com/photo-1545205597-3d9d02c29597?q=80&w=640&auto=format&fit=crop",
  },
];

const GALLERY_PHOTOS = [
  {
    title: "Main Bamboo Shala",
    subtitle: "Natural cross-breeze & sunlit cedarwood",
    category: "Yoga Studio",
    img: "https://images.unsplash.com/photo-1545205597-3d9d02c29597?q=80&w=800&auto=format&fit=crop",
  },
  {
    title: "Morning Vinyasa Flow",
    subtitle: "Intimate 15-student practice sessions",
    category: "Asana Practice",
    img: "https://images.unsplash.com/photo-1544367567-0f2fcb009e0b?q=80&w=800&auto=format&fit=crop",
  },
  {
    title: "Garden Courtyard Café",
    subtitle: "Plant-forward nourishment under the rain tree",
    category: "Nourish Café",
    img: "https://images.unsplash.com/photo-1554118811-1e0d58224f24?q=80&w=800&auto=format&fit=crop",
  },
  {
    title: "Ceremonial Matcha & Tartines",
    subtitle: "Cold-pressed elixirs & fermented sourdough",
    category: "Clean Nutrition",
    img: "https://images.unsplash.com/photo-1536256263959-770b48d82b0a?q=80&w=800&auto=format&fit=crop",
  },
  {
    title: "Tibetan Sound Bath",
    subtitle: "Quartz bowls, gongs & restorative stillness",
    category: "Sound Healing",
    img: "https://images.unsplash.com/photo-1506126613408-eca07ce68773?q=80&w=800&auto=format&fit=crop",
  },
  {
    title: "Pune Community Gathering",
    subtitle: "Connecting after morning practice in Lane 6",
    category: "Satsang",
    img: "https://images.unsplash.com/photo-1524863479829-916d8e77f114?q=80&w=800&auto=format&fit=crop",
  },
];

const FEATURED_MENU = [
  {
    name: "AM:PM Earth Bowl",
    price: "₹380",
    tag: "Vegan • GF",
    desc: "Warm red quinoa, charred broccolini, roasted sweet potato & turmeric tahini.",
    img: "https://images.unsplash.com/photo-1512621776951-a57141f2eefd?q=80&w=640&auto=format&fit=crop",
  },
  {
    name: "Ceremonial Uji Matcha",
    price: "₹260",
    tag: "Organic • Dairy-Free",
    desc: "First-harvest Japanese ceremonial matcha whisked with velvety oat milk.",
    img: "https://images.unsplash.com/photo-1536256263959-770b48d82b0a?q=80&w=640&auto=format&fit=crop",
  },
  {
    name: "Artisan Sourdough Tartine",
    price: "₹340",
    tag: "Plant-Forward",
    desc: "House-fermented sourdough, crushed Hass avocado, hemp seeds & chili oil.",
    img: "https://images.unsplash.com/photo-1525351484163-7529414344d8?q=80&w=640&auto=format&fit=crop",
  },
];

const UPCOMING_EVENTS = [
  {
    title: "Full Moon Quartz Sound Bath",
    when: "Saturday • 6:30 PM IST",
    guide: "Maya Shenoy",
    spots: "6 spots left",
  },
  {
    title: "Sunday Inversions & Breath Lab",
    when: "Sunday • 9:00 AM IST",
    guide: "Ananya Kulkarni & Rohan Deshmukh",
    spots: "4 spots left",
  },
];

export default function HomePage() {
  const [sessions, setSessions] = useState<any[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(true);
  const [activeMediaTab, setActiveMediaTab] = useState<"photos" | "video">("photos");
  const [videoActivated, setVideoActivated] = useState(false);

  useEffect(() => {
    async function loadSessions() {
      try {
        const res = await fetch("/api/booking/sessions");
        const data = await res.json();
        if (data.sessions) {
          setSessions(data.sessions.slice(0, 4));
        }
      } catch {
        // Fallback handled gracefully
      } finally {
        setSessionsLoading(false);
      }
    }
    loadSessions();
  }, []);

  return (
    <div className="bg-background flex flex-col">
      {/* 1. HERO: BOOK NOW FIRST */}
      <section className="relative overflow-hidden pt-8 pb-16 sm:pt-12 lg:pt-16 lg:pb-24 border-b border-border-subtle">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            <div className="lg:col-span-7 space-y-6 text-left">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-brand-pill bg-surface border border-border-subtle text-primary text-xs font-semibold tracking-wide shadow-brand-xs">
                <MapPin className="w-3.5 h-3.5 text-accent shrink-0" />
                <span>Koregaon Park, Pune • Lane 6 Sanctuary</span>
              </div>

              <h1 className="text-fluid-display font-heading font-bold text-text">
                Morning Flow. Evening Stillness. Welcome to THE AM:PM STUDIO.
              </h1>

              <p className="text-base sm:text-lg text-muted leading-relaxed max-w-xl">
                Pune&apos;s sanctuary for sunrise vinyasa, sunset sound baths, and conscious all-day dining. Ground your body in the morning, unwind your mind in the evening.
              </p>

              {/* Prominent Book Now CTA */}
              <div className="pt-1 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                <Link
                  href="/book"
                  className="min-h-[52px] px-7 py-3.5 bg-primary hover:bg-primary-hover text-primary-foreground text-sm sm:text-base font-bold uppercase tracking-wider rounded-brand-lg shadow-brand-md flex items-center justify-center gap-2.5 transition-transform duration-fast ease-studio-out active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                >
                  <Calendar className="w-5 h-5 shrink-0" />
                  <span>Book Now • Reserve Mat</span>
                  <ArrowRight className="w-5 h-5 shrink-0" />
                </Link>

                <Link
                  href="/signup"
                  className="min-h-[52px] px-6 py-3.5 bg-surface hover:bg-surface-muted/60 border border-border text-text text-sm font-semibold rounded-brand-lg shadow-brand-xs hover:border-primary flex items-center justify-center gap-2 transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                >
                  <Sparkles className="w-4 h-4 text-accent shrink-0" />
                  <span>Claim Free Trial (₹0)</span>
                </Link>
              </div>

              {/* Trust Cues */}
              <div className="pt-2 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-medium text-muted">
                <div className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-success shrink-0" />
                  <span>1 Free Class For New Members</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-success shrink-0" />
                  <span>12h Cancellation Credit Refund</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Coffee className="w-4 h-4 text-primary shrink-0" />
                  <span>Organic Courtyard Café</span>
                </div>
              </div>
            </div>

            {/* Hero Visual Card (Priority LCP image via next/image) */}
            <div className="lg:col-span-5 relative">
              <div className="relative rounded-brand-xl overflow-hidden shadow-brand-lg border-4 border-surface aspect-[4/5] bg-surface-muted">
                <Image
                  src="https://images.unsplash.com/photo-1545205597-3d9d02c29597?q=75&w=800&auto=format&fit=crop"
                  alt="THE AM:PM STUDIO Pune Shala"
                  fill
                  priority
                  fetchPriority="high"
                  quality={65}
                  sizes="(max-width: 640px) 92vw, (max-width: 1024px) 70vw, 42vw"
                  className="object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-surface-dark/75 via-surface-dark/15 to-transparent" />

                <div className="absolute bottom-4 left-4 right-4 sm:bottom-6 sm:left-6 sm:right-6 bg-surface/95 backdrop-blur-md rounded-brand-lg p-4 shadow-brand-md border border-border-subtle text-left">
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-semibold text-primary uppercase tracking-wider">
                      Next Available Class
                    </span>
                    <span className="bg-success-soft text-success px-2.5 py-0.5 rounded-brand-pill font-semibold">
                      Spots Open
                    </span>
                  </div>
                  <div className="text-base font-bold text-text">
                    Vinyasa Flow &amp; Alignment
                  </div>
                  <div className="text-xs text-muted mt-0.5">
                    Teacher: Ananya Kulkarni • 60 Mins • Main Shala
                  </div>
                  <Link
                    href="/book"
                    className="mt-3 min-h-[44px] flex items-center justify-center bg-primary hover:bg-primary-hover text-primary-foreground text-xs font-bold uppercase tracking-wider rounded-brand-md transition-transform duration-fast active:scale-[0.98]"
                  >
                    Reserve Spot
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. TRAINERS */}
      <section className="py-16 lg:py-24 bg-surface border-b border-border-subtle">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-10 gap-4">
            <div>
              <span className="shala-badge bg-primary-soft text-primary">
                Our Teachers
              </span>
              <h2 className="text-fluid-h2 font-heading font-bold text-text mt-2.5">
                Guided by Lineage &amp; Presence
              </h2>
            </div>
            <Link
              href="/trainers"
              className="min-h-[44px] inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline self-start sm:self-auto"
            >
              <span>Meet All Teachers</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {FEATURED_TRAINERS.map((trainer) => (
              <Link
                key={trainer.slug}
                href={`/trainers/${trainer.slug}`}
                className="group bg-background/70 rounded-brand-xl overflow-hidden border border-border-subtle hover:border-primary/60 shadow-brand-xs hover:shadow-brand-md transition-all duration-normal flex flex-col"
              >
                <div className="relative aspect-[4/3] w-full bg-surface-muted overflow-hidden">
                  <Image
                    src={trainer.img}
                    alt={trainer.name}
                    fill
                    sizes="(max-width: 768px) 100vw, 33vw"
                    className="object-cover group-hover:scale-105 transition-transform duration-slow ease-studio-out"
                  />
                </div>
                <div className="p-5 flex-1 flex flex-col justify-between space-y-3">
                  <div>
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-secondary">
                      {trainer.specialty}
                    </span>
                    <h3 className="font-heading text-xl font-bold text-text mt-1 group-hover:text-primary transition-colors duration-fast">
                      {trainer.name}
                    </h3>
                    <p className="text-sm text-muted mt-1.5 leading-relaxed">
                      {trainer.story}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-primary pt-1">
                    Read story &amp; classes <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* 3. SCHEDULE */}
      <section className="py-16 lg:py-24 bg-background border-b border-border-subtle">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-10 gap-4">
            <div>
              <span className="shala-badge bg-primary-soft text-primary">
                Daily Schedule
              </span>
              <h2 className="text-fluid-h2 font-heading font-bold text-text mt-2.5">
                Reserve Your Spot Today
              </h2>
            </div>
            <Link
              href="/book"
              className="min-h-[44px] inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline self-start sm:self-auto"
            >
              <span>Open 7-Day Calendar</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 min-h-[240px]">
            {sessionsLoading ? (
              [1, 2, 3, 4].map((n) => (
                <div
                  key={n}
                  className="bg-surface rounded-brand-lg border border-border-subtle p-5 space-y-4 min-h-[232px]"
                >
                  <div className="flex justify-between">
                    <Skeleton className="h-4 w-16" />
                    <Skeleton className="h-5 w-20 rounded-full" />
                  </div>
                  <Skeleton className="h-6 w-36" />
                  <Skeleton className="h-10 w-full" />
                  <Skeleton className="h-11 w-full rounded-brand-md" />
                </div>
              ))
            ) : sessions.length > 0 ? (
              sessions.map((session) => (
                <div
                  key={session.id}
                  className="bg-surface rounded-brand-lg border border-border-subtle p-5 shadow-brand-xs hover:border-primary/60 transition-colors duration-fast flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between text-xs mb-3">
                      <span className="font-semibold text-muted">
                        {new Date(session.start_time).toLocaleTimeString("en-IN", {
                          timeZone: "Asia/Kolkata",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                      <span className="text-[11px] font-semibold bg-success-soft text-success px-2.5 py-0.5 rounded-brand-pill">
                        {session.spotsRemaining} spots left
                      </span>
                    </div>
                    <h3 className="text-base font-bold text-text mb-1">
                      {session.class_types.name}
                    </h3>
                    <p className="text-xs text-muted mb-4 line-clamp-2">
                      {session.class_types.description}
                    </p>
                    <div className="text-xs text-text mb-5 flex items-center gap-1.5">
                      <User className="w-3.5 h-3.5 text-primary shrink-0" />
                      <span>
                        Teacher: <strong>{session.trainers.name}</strong>
                      </span>
                    </div>
                  </div>

                  <Link
                    href="/book"
                    className="min-h-[44px] w-full flex items-center justify-center bg-primary hover:bg-primary-hover text-primary-foreground text-xs font-bold uppercase tracking-wider rounded-brand-md shadow-brand-xs transition-transform duration-fast active:scale-[0.98]"
                  >
                    Book Spot
                  </Link>
                </div>
              ))
            ) : (
              <div className="sm:col-span-2 lg:col-span-4 bg-surface rounded-brand-lg border border-border-subtle p-10 text-center text-muted">
                <p className="text-sm">Explore all upcoming classes on our interactive schedule.</p>
                <Link
                  href="/book"
                  className="mt-4 min-h-[44px] inline-flex items-center justify-center px-6 py-2.5 bg-primary hover:bg-primary-hover text-primary-foreground text-xs font-bold uppercase tracking-wider rounded-brand-md shadow-brand-xs"
                >
                  Open Booking Calendar
                </Link>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 4. GALLERY & LAZY-LOADED VIDEO TOUR */}
      <section className="py-16 lg:py-24 bg-surface border-b border-border-subtle">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between mb-10 gap-5">
            <div>
              <span className="shala-badge bg-primary-soft text-primary">
                The Space
              </span>
              <h2 className="text-fluid-h2 font-heading font-bold text-text mt-2.5">
                Life at THE AM:PM STUDIO
              </h2>
              <p className="text-sm text-muted mt-1.5 max-w-xl">
                Natural bamboo light, grounding sound baths, and plant-forward courtyard dining in Koregaon Park.
              </p>
            </div>

            <div className="inline-flex items-center bg-background p-1 rounded-brand-md border border-border-subtle self-start">
              <button
                type="button"
                onClick={() => setActiveMediaTab("photos")}
                className={`min-h-[44px] px-4 py-2 rounded-brand-sm text-xs font-bold uppercase tracking-wider transition-colors duration-fast ${
                  activeMediaTab === "photos"
                    ? "bg-primary text-primary-foreground shadow-brand-xs"
                    : "text-muted hover:text-text"
                }`}
              >
                Photos
              </button>
              <button
                type="button"
                onClick={() => setActiveMediaTab("video")}
                className={`min-h-[44px] px-4 py-2 rounded-brand-sm text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 transition-colors duration-fast ${
                  activeMediaTab === "video"
                    ? "bg-primary text-primary-foreground shadow-brand-xs"
                    : "text-muted hover:text-text"
                }`}
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Studio Film</span>
              </button>
            </div>
          </div>

          {activeMediaTab === "photos" ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 studio-fade-in">
              {GALLERY_PHOTOS.map((item) => (
                <div
                  key={item.title}
                  className="group relative rounded-brand-lg overflow-hidden aspect-[4/3] bg-surface-muted shadow-brand-xs border border-border-subtle"
                >
                  <Image
                    src={item.img}
                    alt={item.title}
                    fill
                    sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                    className="object-cover group-hover:scale-105 transition-transform duration-slow ease-studio-out"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-surface-dark/85 via-surface-dark/20 to-transparent" />
                  <div className="absolute bottom-4 left-4 right-4 text-surface">
                    <span className="text-[10px] uppercase font-bold tracking-widest text-accent bg-surface-dark/65 px-2 py-0.5 rounded-brand-xs backdrop-blur-sm">
                      {item.category}
                    </span>
                    <h3 className="text-base font-heading font-bold mt-1.5">{item.title}</h3>
                    <p className="text-xs text-secondary-soft mt-0.5 line-clamp-1">{item.subtitle}</p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="relative rounded-brand-xl overflow-hidden shadow-brand-lg border border-border-subtle aspect-video max-w-4xl mx-auto bg-surface-dark studio-fade-in">
              {!videoActivated ? (
                <>
                  <Image
                    src="https://images.unsplash.com/photo-1506126613408-eca07ce68773?q=80&w=1200&auto=format&fit=crop"
                    alt="A Day at THE AM:PM STUDIO film preview"
                    fill
                    sizes="(max-width: 1024px) 100vw, 896px"
                    className="object-cover opacity-55"
                  />
                  <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center text-surface">
                    <button
                      type="button"
                      onClick={() => setVideoActivated(true)}
                      aria-label="Preview studio walkthrough reel"
                      className="w-20 h-20 rounded-full bg-primary hover:bg-primary-hover text-primary-foreground flex items-center justify-center shadow-brand-lg transition-transform duration-fast active:scale-95 mb-4"
                    >
                      <Play className="w-8 h-8 fill-current ml-1" />
                    </button>
                    <h3 className="text-2xl sm:text-3xl font-heading font-bold">
                      A Day at THE AM:PM STUDIO
                    </h3>
                    <p className="text-xs sm:text-sm text-secondary-soft mt-2 max-w-md">
                      Tap to open our studio walkthrough preview (lazy-loaded on demand to keep mobile pages fast).
                    </p>
                  </div>
                </>
              ) : (
                <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center text-secondary-soft bg-surface-dark space-y-4">
                  <p className="text-xs uppercase tracking-widest text-accent font-semibold">
                    Studio Walkthrough Reel
                  </p>
                  <p className="max-w-md text-sm leading-relaxed">
                    Our Koregaon Park sanctuary film is being finalized with studio footage. Visit in person for a complimentary tour and trial class.
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                    <Link
                      href="/book"
                      className="min-h-[44px] px-5 py-2.5 bg-primary hover:bg-primary-hover text-primary-foreground text-xs font-bold uppercase tracking-wider rounded-brand-md inline-flex items-center gap-2"
                    >
                      <Calendar className="w-4 h-4" />
                      <span>Book a Trial Visit</span>
                    </Link>
                    <button
                      type="button"
                      onClick={() => setVideoActivated(false)}
                      className="min-h-[44px] px-4 py-2 bg-surface/10 hover:bg-surface/15 text-surface text-xs font-semibold rounded-brand-md"
                    >
                      Close Preview
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* 5. NOURISH CAFÉ MENU PREVIEW */}
      <section className="py-16 lg:py-24 bg-background border-b border-border-subtle">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-10 gap-4">
            <div>
              <span className="shala-badge bg-accent-soft text-primary">
                Nourish Café
              </span>
              <h2 className="text-fluid-h2 font-heading font-bold text-text mt-2.5">
                Practice Intentionally. Nourish Unconditionally.
              </h2>
            </div>
            <Link
              href="/menu"
              className="min-h-[44px] inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline self-start sm:self-auto"
            >
              <span>Explore Full Menu</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {FEATURED_MENU.map((dish) => (
              <Link
                key={dish.name}
                href="/menu"
                className="group bg-surface rounded-brand-xl overflow-hidden border border-border-subtle hover:border-primary/60 shadow-brand-xs hover:shadow-brand-md transition-all duration-normal flex flex-col"
              >
                <div className="relative aspect-[16/10] w-full bg-surface-muted overflow-hidden">
                  <Image
                    src={dish.img}
                    alt={dish.name}
                    fill
                    sizes="(max-width: 768px) 100vw, 33vw"
                    className="object-cover group-hover:scale-105 transition-transform duration-slow ease-studio-out"
                  />
                </div>
                <div className="p-5 space-y-2 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-heading text-lg font-bold text-text group-hover:text-primary transition-colors duration-fast">
                      {dish.name}
                    </h3>
                    <span className="font-semibold text-sm text-text whitespace-nowrap">
                      {dish.price}
                    </span>
                  </div>
                  <span className="inline-block text-[11px] font-semibold text-success bg-success-soft px-2.5 py-0.5 rounded-brand-pill">
                    {dish.tag}
                  </span>
                  <p className="text-sm text-muted leading-relaxed pt-1">
                    {dish.desc}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* 6. EVENTS PREVIEW */}
      <section className="py-16 lg:py-20 bg-surface border-b border-border-subtle">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-8 gap-4">
            <div>
              <span className="shala-badge bg-accent-soft text-text">
                Workshops &amp; Sound Baths
              </span>
              <h2 className="text-fluid-h2 font-heading font-bold text-text mt-2.5">
                Upcoming Gatherings
              </h2>
            </div>
            <Link
              href="/events"
              className="min-h-[44px] inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline self-start sm:self-auto"
            >
              <span>All Events</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {UPCOMING_EVENTS.map((ev) => (
              <div
                key={ev.title}
                className="bg-background/75 rounded-brand-xl border border-border-subtle p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-secondary">
                    <Clock className="w-3.5 h-3.5" />
                    <span>{ev.when}</span>
                  </div>
                  <h3 className="font-heading text-xl font-bold text-text">
                    {ev.title}
                  </h3>
                  <p className="text-xs text-muted">
                    Led by {ev.guide} • <strong className="text-primary">{ev.spots}</strong>
                  </p>
                </div>
                <Link
                  href="/events"
                  className="min-h-[44px] px-5 py-2.5 bg-surface-dark hover:bg-primary text-primary-foreground text-xs font-bold uppercase tracking-wider rounded-brand-md inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors duration-fast shrink-0"
                >
                  <span>Reserve</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 7. FINAL CTA BAR */}
      <section className="py-14 bg-primary text-primary-foreground text-center">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-4">
          <h2 className="text-fluid-h2 font-heading font-bold">
            Step Onto The Mat in Pune
          </h2>
          <p className="text-sm sm:text-base text-primary-foreground/90 max-w-xl mx-auto">
            Your first class is completely complimentary. Experience our instructors and peaceful Koregaon Park space with zero obligation.
          </p>
          <div className="pt-3 flex flex-col sm:flex-row items-center justify-center gap-3">
            <Link
              href="/book"
              className="min-h-[48px] w-full sm:w-auto px-8 py-3 bg-surface text-primary font-bold text-xs uppercase tracking-wider rounded-brand-md shadow-brand-md hover:bg-background flex items-center justify-center transition-colors duration-fast"
            >
              Book Now • View Calendar
            </Link>
            <Link
              href="/packs"
              className="min-h-[48px] w-full sm:w-auto px-8 py-3 bg-surface-dark/25 hover:bg-surface-dark/40 text-primary-foreground font-semibold text-xs uppercase tracking-wider rounded-brand-md border border-primary-foreground/35 flex items-center justify-center transition-colors duration-fast"
            >
              View Class Packs
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
