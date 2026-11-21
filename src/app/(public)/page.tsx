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
    <div className="bg-studio-linen flex flex-col">
      {/* 1. HERO: BOOK NOW FIRST */}
      <section className="relative overflow-hidden pt-8 pb-16 sm:pt-12 lg:pt-16 lg:pb-24 border-b border-studio-linen-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            <div className="lg:col-span-7 space-y-6 text-left">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-studio-sage-light border border-studio-sage/25 text-studio-sage text-xs font-semibold tracking-wide">
                <MapPin className="w-3.5 h-3.5 text-studio-terracotta shrink-0" />
                <span>Koregaon Park, Pune • Lane 6 Sanctuary</span>
              </div>

              <h1 className="text-fluid-display font-serif font-bold text-studio-slate">
                Morning Flow. Evening Stillness. Welcome to THE AM:PM STUDIO.
              </h1>

              <p className="text-base sm:text-lg text-studio-slate-light leading-relaxed max-w-xl">
                Pune&apos;s sanctuary for sunrise vinyasa, sunset sound baths, and conscious all-day dining. Ground your body in the morning, unwind your mind in the evening.
              </p>

              {/* Prominent Book Now CTA */}
              <div className="pt-1 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                <Link
                  href="/book"
                  className="min-h-[52px] px-7 py-3.5 bg-studio-terracotta hover:bg-studio-terracotta-hover text-white text-sm sm:text-base font-bold uppercase tracking-wider rounded-studio-lg shadow-studio-md flex items-center justify-center gap-2.5 transition-transform duration-fast ease-studio-out active:scale-[0.98]"
                >
                  <Calendar className="w-5 h-5 shrink-0" />
                  <span>Book Now • Reserve Mat</span>
                  <ArrowRight className="w-5 h-5 shrink-0" />
                </Link>

                <Link
                  href="/signup"
                  className="min-h-[52px] px-6 py-3.5 bg-white hover:bg-studio-linen-dark/40 border border-studio-linen-border text-studio-slate text-sm font-semibold rounded-studio-lg shadow-studio-xs hover:border-studio-terracotta flex items-center justify-center gap-2 transition-colors duration-fast"
                >
                  <Sparkles className="w-4 h-4 text-studio-terracotta shrink-0" />
                  <span>Claim Free Trial (₹0)</span>
                </Link>
              </div>

              {/* Trust Cues */}
              <div className="pt-2 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-medium text-studio-slate-light">
                <div className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-studio-sage shrink-0" />
                  <span>1 Free Class For New Members</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-studio-sage shrink-0" />
                  <span>12h Cancellation Credit Refund</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Coffee className="w-4 h-4 text-studio-terracotta shrink-0" />
                  <span>Organic Courtyard Café</span>
                </div>
              </div>
            </div>

            {/* Hero Visual Card (Priority LCP image via next/image) */}
            <div className="lg:col-span-5 relative">
              <div className="relative rounded-studio-xl overflow-hidden shadow-studio-lg border-4 border-white aspect-[4/5] bg-studio-linen-dark">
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
                <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent" />

                <div className="absolute bottom-4 left-4 right-4 sm:bottom-6 sm:left-6 sm:right-6 bg-white/95 backdrop-blur-md rounded-studio-lg p-4 shadow-studio-md border border-white/60 text-left">
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-semibold text-studio-sage uppercase tracking-wider">
                      Next Available Class
                    </span>
                    <span className="bg-studio-sage-light text-studio-sage px-2.5 py-0.5 rounded-full font-semibold">
                      Spots Open
                    </span>
                  </div>
                  <div className="text-base font-bold text-studio-slate">
                    Vinyasa Flow &amp; Alignment
                  </div>
                  <div className="text-xs text-studio-slate-light mt-0.5">
                    Teacher: Ananya Kulkarni • 60 Mins • Main Shala
                  </div>
                  <Link
                    href="/book"
                    className="mt-3 min-h-[44px] flex items-center justify-center bg-studio-terracotta hover:bg-studio-terracotta-hover text-white text-xs font-bold uppercase tracking-wider rounded-studio-md transition-transform duration-fast active:scale-[0.98]"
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
      <section className="py-16 lg:py-24 bg-white border-b border-studio-linen-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-10 gap-4">
            <div>
              <span className="shala-badge bg-studio-sage-light text-studio-sage">
                Our Teachers
              </span>
              <h2 className="text-fluid-h2 font-serif font-bold text-studio-slate mt-2.5">
                Guided by Lineage &amp; Presence
              </h2>
            </div>
            <Link
              href="/trainers"
              className="min-h-[44px] inline-flex items-center gap-1.5 text-sm font-semibold text-studio-terracotta hover:underline self-start sm:self-auto"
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
                className="group bg-studio-linen/60 rounded-studio-xl overflow-hidden border border-studio-linen-border hover:border-studio-terracotta/60 shadow-studio-xs hover:shadow-studio-md transition-all duration-normal flex flex-col"
              >
                <div className="relative aspect-[4/3] w-full bg-studio-linen-dark overflow-hidden">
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
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-studio-sage">
                      {trainer.specialty}
                    </span>
                    <h3 className="font-serif text-xl font-bold text-studio-slate mt-1 group-hover:text-studio-terracotta transition-colors duration-fast">
                      {trainer.name}
                    </h3>
                    <p className="text-sm text-studio-slate-light mt-1.5 leading-relaxed">
                      {trainer.story}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-studio-terracotta pt-1">
                    Read story &amp; classes <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* 3. SCHEDULE */}
      <section className="py-16 lg:py-24 bg-studio-linen border-b border-studio-linen-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-10 gap-4">
            <div>
              <span className="shala-badge bg-studio-sage-light text-studio-sage">
                Daily Schedule
              </span>
              <h2 className="text-fluid-h2 font-serif font-bold text-studio-slate mt-2.5">
                Reserve Your Spot Today
              </h2>
            </div>
            <Link
              href="/book"
              className="min-h-[44px] inline-flex items-center gap-1.5 text-sm font-semibold text-studio-terracotta hover:underline self-start sm:self-auto"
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
                  className="bg-white rounded-studio-lg border border-studio-linen-border p-5 space-y-4 min-h-[232px]"
                >
                  <div className="flex justify-between">
                    <Skeleton className="h-4 w-16" />
                    <Skeleton className="h-5 w-20 rounded-full" />
                  </div>
                  <Skeleton className="h-6 w-36" />
                  <Skeleton className="h-10 w-full" />
                  <Skeleton className="h-11 w-full rounded-studio-md" />
                </div>
              ))
            ) : sessions.length > 0 ? (
              sessions.map((session) => (
                <div
                  key={session.id}
                  className="bg-white rounded-studio-lg border border-studio-linen-border p-5 shadow-studio-xs hover:border-studio-terracotta/60 transition-colors duration-fast flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between text-xs mb-3">
                      <span className="font-semibold text-studio-slate-light">
                        {new Date(session.start_time).toLocaleTimeString("en-IN", {
                          timeZone: "Asia/Kolkata",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                      <span className="text-[11px] font-semibold bg-studio-sage-light text-studio-sage px-2.5 py-0.5 rounded-full">
                        {session.spotsRemaining} spots left
                      </span>
                    </div>
                    <h3 className="text-base font-bold text-studio-slate mb-1">
                      {session.class_types.name}
                    </h3>
                    <p className="text-xs text-studio-slate-light mb-4 line-clamp-2">
                      {session.class_types.description}
                    </p>
                    <div className="text-xs text-studio-slate mb-5 flex items-center gap-1.5">
                      <User className="w-3.5 h-3.5 text-studio-sage shrink-0" />
                      <span>
                        Teacher: <strong>{session.trainers.name}</strong>
                      </span>
                    </div>
                  </div>

                  <Link
                    href="/book"
                    className="min-h-[44px] w-full flex items-center justify-center bg-studio-terracotta hover:bg-studio-terracotta-hover text-white text-xs font-bold uppercase tracking-wider rounded-studio-md shadow-studio-xs transition-transform duration-fast active:scale-[0.98]"
                  >
                    Book Spot
                  </Link>
                </div>
              ))
            ) : (
              <div className="sm:col-span-2 lg:col-span-4 bg-white rounded-studio-lg border border-studio-linen-border p-10 text-center text-studio-slate-light">
                <p className="text-sm">Explore all upcoming classes on our interactive schedule.</p>
                <Link
                  href="/book"
                  className="mt-4 min-h-[44px] inline-flex items-center justify-center px-6 py-2.5 bg-studio-terracotta text-white text-xs font-bold uppercase tracking-wider rounded-studio-md shadow-studio-xs"
                >
                  Open Booking Calendar
                </Link>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 4. GALLERY & LAZY-LOADED VIDEO TOUR */}
      <section className="py-16 lg:py-24 bg-white border-b border-studio-linen-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between mb-10 gap-5">
            <div>
              <span className="shala-badge bg-studio-sage-light text-studio-sage">
                The Space
              </span>
              <h2 className="text-fluid-h2 font-serif font-bold text-studio-slate mt-2.5">
                Life at THE AM:PM STUDIO
              </h2>
              <p className="text-sm text-studio-slate-light mt-1.5 max-w-xl">
                Natural bamboo light, grounding sound baths, and plant-forward courtyard dining in Koregaon Park.
              </p>
            </div>

            <div className="inline-flex items-center bg-studio-linen p-1 rounded-studio-md border border-studio-linen-border self-start">
              <button
                type="button"
                onClick={() => setActiveMediaTab("photos")}
                className={`min-h-[44px] px-4 py-2 rounded-studio-sm text-xs font-bold uppercase tracking-wider transition-colors duration-fast ${
                  activeMediaTab === "photos"
                    ? "bg-studio-terracotta text-white shadow-studio-xs"
                    : "text-studio-slate-light hover:text-studio-slate"
                }`}
              >
                Photos
              </button>
              <button
                type="button"
                onClick={() => setActiveMediaTab("video")}
                className={`min-h-[44px] px-4 py-2 rounded-studio-sm text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 transition-colors duration-fast ${
                  activeMediaTab === "video"
                    ? "bg-studio-terracotta text-white shadow-studio-xs"
                    : "text-studio-slate-light hover:text-studio-slate"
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
                  className="group relative rounded-studio-lg overflow-hidden aspect-[4/3] bg-studio-linen-dark shadow-studio-xs border border-studio-linen-border"
                >
                  <Image
                    src={item.img}
                    alt={item.title}
                    fill
                    sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                    className="object-cover group-hover:scale-105 transition-transform duration-slow ease-studio-out"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                  <div className="absolute bottom-4 left-4 right-4 text-white">
                    <span className="text-[10px] uppercase font-bold tracking-widest text-amber-200 bg-black/45 px-2 py-0.5 rounded backdrop-blur-sm">
                      {item.category}
                    </span>
                    <h3 className="text-base font-serif font-bold mt-1.5">{item.title}</h3>
                    <p className="text-xs text-stone-200 mt-0.5 line-clamp-1">{item.subtitle}</p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="relative rounded-studio-xl overflow-hidden shadow-studio-lg border border-studio-linen-border aspect-video max-w-4xl mx-auto bg-studio-slate-dark studio-fade-in">
              {!videoActivated ? (
                <>
                  <Image
                    src="https://images.unsplash.com/photo-1506126613408-eca07ce68773?q=80&w=1200&auto=format&fit=crop"
                    alt="A Day at THE AM:PM STUDIO film preview"
                    fill
                    sizes="(max-width: 1024px) 100vw, 896px"
                    className="object-cover opacity-55"
                  />
                  <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center text-white">
                    <button
                      type="button"
                      onClick={() => setVideoActivated(true)}
                      aria-label="Preview studio walkthrough reel"
                      className="w-20 h-20 rounded-full bg-studio-terracotta hover:bg-studio-terracotta-hover text-white flex items-center justify-center shadow-studio-lg transition-transform duration-fast active:scale-95 mb-4"
                    >
                      <Play className="w-8 h-8 fill-white ml-1" />
                    </button>
                    <h3 className="text-2xl sm:text-3xl font-serif font-bold">
                      A Day at THE AM:PM STUDIO
                    </h3>
                    <p className="text-xs sm:text-sm text-stone-200 mt-2 max-w-md">
                      Tap to open our studio walkthrough preview (lazy-loaded on demand to keep mobile pages fast).
                    </p>
                  </div>
                </>
              ) : (
                <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center text-stone-200 bg-studio-slate-dark space-y-4">
                  <p className="text-xs uppercase tracking-widest text-amber-300 font-semibold">
                    Studio Walkthrough Reel
                  </p>
                  <p className="max-w-md text-sm leading-relaxed">
                    Our Koregaon Park sanctuary film is being finalized with studio footage. Visit in person for a complimentary tour and trial class.
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                    <Link
                      href="/book"
                      className="min-h-[44px] px-5 py-2.5 bg-studio-terracotta hover:bg-studio-terracotta-hover text-white text-xs font-bold uppercase tracking-wider rounded-studio-md inline-flex items-center gap-2"
                    >
                      <Calendar className="w-4 h-4" />
                      <span>Book a Trial Visit</span>
                    </Link>
                    <button
                      type="button"
                      onClick={() => setVideoActivated(false)}
                      className="min-h-[44px] px-4 py-2 bg-white/10 hover:bg-white/15 text-white text-xs font-semibold rounded-studio-md"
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
      <section className="py-16 lg:py-24 bg-studio-linen border-b border-studio-linen-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-10 gap-4">
            <div>
              <span className="shala-badge bg-studio-terracotta-light text-studio-terracotta">
                Nourish Café
              </span>
              <h2 className="text-fluid-h2 font-serif font-bold text-studio-slate mt-2.5">
                Practice Intentionally. Nourish Unconditionally.
              </h2>
            </div>
            <Link
              href="/menu"
              className="min-h-[44px] inline-flex items-center gap-1.5 text-sm font-semibold text-studio-terracotta hover:underline self-start sm:self-auto"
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
                className="group bg-white rounded-studio-xl overflow-hidden border border-studio-linen-border hover:border-studio-terracotta/60 shadow-studio-xs hover:shadow-studio-md transition-all duration-normal flex flex-col"
              >
                <div className="relative aspect-[16/10] w-full bg-studio-linen-dark overflow-hidden">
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
                    <h3 className="font-serif text-lg font-bold text-studio-slate group-hover:text-studio-terracotta transition-colors duration-fast">
                      {dish.name}
                    </h3>
                    <span className="font-semibold text-sm text-studio-slate whitespace-nowrap">
                      {dish.price}
                    </span>
                  </div>
                  <span className="inline-block text-[11px] font-semibold text-studio-sage bg-studio-sage-light px-2.5 py-0.5 rounded-full">
                    {dish.tag}
                  </span>
                  <p className="text-sm text-studio-slate-light leading-relaxed pt-1">
                    {dish.desc}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* 6. EVENTS PREVIEW */}
      <section className="py-16 lg:py-20 bg-white border-b border-studio-linen-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-8 gap-4">
            <div>
              <span className="shala-badge bg-studio-clay-light text-studio-slate">
                Workshops &amp; Sound Baths
              </span>
              <h2 className="text-fluid-h2 font-serif font-bold text-studio-slate mt-2.5">
                Upcoming Gatherings
              </h2>
            </div>
            <Link
              href="/events"
              className="min-h-[44px] inline-flex items-center gap-1.5 text-sm font-semibold text-studio-terracotta hover:underline self-start sm:self-auto"
            >
              <span>All Events</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {UPCOMING_EVENTS.map((ev) => (
              <div
                key={ev.title}
                className="bg-studio-linen/70 rounded-studio-xl border border-studio-linen-border p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-studio-sage">
                    <Clock className="w-3.5 h-3.5" />
                    <span>{ev.when}</span>
                  </div>
                  <h3 className="font-serif text-xl font-bold text-studio-slate">
                    {ev.title}
                  </h3>
                  <p className="text-xs text-studio-slate-light">
                    Led by {ev.guide} • <strong className="text-studio-terracotta">{ev.spots}</strong>
                  </p>
                </div>
                <Link
                  href="/events"
                  className="min-h-[44px] px-5 py-2.5 bg-studio-slate-dark hover:bg-studio-terracotta text-white text-xs font-bold uppercase tracking-wider rounded-studio-md inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors duration-fast shrink-0"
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
      <section className="py-14 bg-studio-terracotta text-white text-center">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-4">
          <h2 className="text-fluid-h2 font-serif font-bold">
            Step Onto The Mat in Pune
          </h2>
          <p className="text-sm sm:text-base text-white/95 max-w-xl mx-auto">
            Your first class is completely complimentary. Experience our instructors and peaceful Koregaon Park space with zero obligation.
          </p>
          <div className="pt-3 flex flex-col sm:flex-row items-center justify-center gap-3">
            <Link
              href="/book"
              className="min-h-[48px] w-full sm:w-auto px-8 py-3 bg-white text-studio-terracotta font-bold text-xs uppercase tracking-wider rounded-studio-md shadow-studio-md hover:bg-studio-linen flex items-center justify-center transition-colors duration-fast"
            >
              Book Now • View Calendar
            </Link>
            <Link
              href="/packs"
              className="min-h-[48px] w-full sm:w-auto px-8 py-3 bg-black/25 hover:bg-black/35 text-white font-semibold text-xs uppercase tracking-wider rounded-studio-md border border-white/35 flex items-center justify-center transition-colors duration-fast"
            >
              View Class Packs
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
