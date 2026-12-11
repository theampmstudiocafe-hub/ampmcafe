"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  Sparkles,
  ArrowLeft,
  ArrowRight,
  Instagram,
  Calendar,
  Clock,
  MapPin,
  CheckCircle2,
  Award,
  BookOpen,
  Heart,
  UserCheck,
} from "lucide-react";

interface UpcomingSession {
  id: string;
  room: string;
  start_time: string;
  end_time: string;
  capacity: number;
  class_types: {
    name: string;
    duration_minutes: number;
    color_hex: string;
  };
}

interface TrainerDetail {
  id: string;
  name: string;
  slug: string;
  bio: string;
  story: string;
  specialties: string[];
  instagram_handle: string;
  media_urls: string[];
  upcomingSessions: UpcomingSession[];
}

export default function TrainerDetailPage() {
  const params = useParams();
  const slug = params?.slug as string;

  const [trainer, setTrainer] = useState<TrainerDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!slug) return;

    async function fetchTrainer() {
      try {
        const res = await fetch(`/api/content/trainers?slug=${slug}`);
        const json = await res.json();
        if (json.trainer) {
          setTrainer(json.trainer);
        } else {
          setError(json.error || "Teacher not found");
        }
      } catch (err) {
        setError("Failed to load teacher story");
      } finally {
        setLoading(false);
      }
    }

    fetchTrainer();
  }, [slug]);

  if (loading) {
    return (
      <div className="min-h-dvh bg-background flex items-center justify-center pt-20">
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
          <p className="mt-3 text-sm text-muted">
            Connecting to teacher&apos;s story...
          </p>
        </div>
      </div>
    );
  }

  if (error || !trainer) {
    return (
      <div className="min-h-dvh bg-background flex items-center justify-center pt-20 px-4 sm:px-6">
        <div className="text-center max-w-md bg-surface p-8 rounded-brand-xl border border-border-subtle shadow-brand-sm">
          <h2 className="text-xl font-heading font-bold text-text mb-2">Teacher Not Found</h2>
          <p className="text-xs text-muted mb-6">
            We couldn&apos;t locate the teacher profile you&apos;re looking for.
          </p>
          <Link
            href="/trainers"
            className="min-h-[44px] inline-flex items-center justify-center px-6 py-2.5 bg-primary hover:bg-primary-hover text-primary-foreground rounded-brand-pill text-xs uppercase tracking-wider font-semibold transition-colors duration-fast"
          >
            ← Back to Teachers
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-background text-text">
      {/* Breadcrumb Header */}
      <section className="pt-8 pb-5 px-4 sm:px-6 max-w-6xl mx-auto border-b border-border-subtle">
        <div className="flex items-center gap-2 text-xs text-muted">
          <Link href="/" className="hover:text-primary transition-colors">
            Home
          </Link>
          <span>/</span>
          <Link href="/trainers" className="hover:text-primary transition-colors">
            Teachers
          </Link>
          <span>/</span>
          <span className="text-text font-semibold">{trainer.name}</span>
        </div>
      </section>

      {/* Hero Overview */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 py-10 sm:py-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
          {/* Portrait Column */}
          <div className="lg:col-span-5 space-y-6">
            <div className="relative rounded-brand-xl overflow-hidden shadow-brand-lg aspect-[3/4] bg-surface-muted border border-border-subtle">
              <img
                src={
                  trainer.media_urls?.[0] ||
                  "https://images.unsplash.com/photo-1594381898411-846e7d193883?q=80&w=800&auto=format&fit=crop"
                }
                alt={trainer.name}
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-surface-dark/80 via-transparent to-transparent flex items-end p-6 sm:p-8">
                <div>
                  <h1 className="text-3xl font-heading font-bold text-surface">{trainer.name}</h1>
                  <p className="text-xs text-accent tracking-wide mt-1 font-medium">
                    Resident Teacher • Koregaon Park Shala
                  </p>
                </div>
              </div>
            </div>

            {/* Quick Profile Stats Box */}
            <div className="bg-surface p-6 rounded-brand-xl border border-border-subtle shadow-brand-sm space-y-4">
              <h3 className="text-overline text-muted">
                Specialties &amp; Focus
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {trainer.specialties?.map((spec) => (
                  <span
                    key={spec}
                    className="px-3 py-1 rounded-brand-pill text-xs font-semibold bg-accent-soft text-primary border border-accent/30"
                  >
                    {spec}
                  </span>
                ))}
              </div>

              {trainer.instagram_handle && (
                <div className="pt-2 border-t border-border-subtle flex items-center justify-between text-xs">
                  <span className="text-muted">Connect on Social:</span>
                  <a
                    href={`https://instagram.com/${trainer.instagram_handle.replace("@", "")}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-text hover:text-primary font-semibold inline-flex items-center gap-1.5 transition-colors"
                  >
                    <Instagram className="w-3.5 h-3.5 text-primary" />
                    {trainer.instagram_handle}
                  </a>
                </div>
              )}
            </div>

            {/* Private 1-on-1 Box */}
            <div className="bg-surface-dark text-background p-6 rounded-brand-xl shadow-brand-md space-y-3 border border-surface/10">
              <div className="flex items-center gap-2 text-accent text-xs font-semibold uppercase tracking-widest">
                <Sparkles className="w-4 h-4" /> Private 1-on-1 Instruction
              </div>
              <h4 className="text-lg font-heading font-bold text-surface">
                Work Privately with {trainer.name.split(" ")[0]}
              </h4>
              <p className="text-xs text-secondary-soft/85 leading-relaxed">
                Personalized biomechanical postural correction, dedicated breathwork,
                or trauma-informed restoration tailored to your body.
              </p>
              <div className="pt-2 flex items-center justify-between">
                <div>
                  <span className="text-xs text-secondary">Starting at</span>
                  <p className="text-lg font-semibold text-surface">₹2,500 / 60 min</p>
                </div>
                <Link
                  href={`/contact?subject=Private Session with ${encodeURIComponent(trainer.name)}`}
                  className="min-h-[44px] inline-flex items-center px-5 py-2 bg-accent hover:bg-accent-hover text-text font-bold rounded-brand-pill text-xs uppercase tracking-wider transition-colors duration-fast"
                >
                  Inquire
                </Link>
              </div>
            </div>
          </div>

          {/* Teacher Story & Class Schedule Column */}
          <div className="lg:col-span-7 space-y-8 sm:space-y-10">
            {/* Story & Philosophy */}
            <div className="bg-surface p-6 sm:p-8 md:p-10 rounded-brand-xl border border-border-subtle shadow-brand-sm space-y-6">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-brand-pill bg-primary-soft text-primary text-xs font-semibold uppercase tracking-wider">
                <BookOpen className="w-3.5 h-3.5" />
                Lineage &amp; Biography
              </div>
              <h2 className="text-2xl md:text-3xl font-heading font-bold text-text leading-snug">
                &ldquo;Movement is the physical prayer; the breath is the silence.&rdquo;
              </h2>
              <div className="text-sm text-muted leading-relaxed space-y-4">
                <p>{trainer.story}</p>
                <p>{trainer.bio}</p>
              </div>

              {/* Guiding Principles */}
              <div className="pt-6 border-t border-border-subtle grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-brand-lg bg-background border border-border-subtle space-y-1">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-text flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-success" />
                    Anatomical Precision
                  </h4>
                  <p className="text-[11px] text-muted leading-relaxed">
                    Grounding cues that prioritize joint longevity, kinetic stability,
                    and nervous system safety.
                  </p>
                </div>

                <div className="p-4 rounded-brand-lg bg-background border border-border-subtle space-y-1">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-text flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-success" />
                    Breath-Led Transitions
                  </h4>
                  <p className="text-[11px] text-muted leading-relaxed">
                    Every movement synchronizes with pranayama, allowing the mind to
                    surrender into moving meditation.
                  </p>
                </div>
              </div>
            </div>

            {/* Upcoming Classes Taught by this Trainer */}
            <div className="bg-surface p-6 sm:p-8 md:p-10 rounded-brand-xl border border-border-subtle shadow-brand-sm space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="text-xl font-heading font-bold text-text">
                    Upcoming Classes with {trainer.name.split(" ")[0]}
                  </h3>
                  <p className="text-xs text-muted mt-0.5">
                    Reserved spots in our Koregaon Park shala
                  </p>
                </div>
                <Link
                  href={`/book?trainer=${trainer.slug}`}
                  className="text-xs font-semibold text-primary hover:underline flex items-center gap-1"
                >
                  View full schedule <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>

              {trainer.upcomingSessions && trainer.upcomingSessions.length > 0 ? (
                <div className="space-y-3">
                  {trainer.upcomingSessions.map((session) => {
                    const startDate = new Date(session.start_time);
                    const formattedDate = startDate.toLocaleDateString("en-IN", {
                      weekday: "short",
                      month: "short",
                      day: "numeric",
                    });
                    const formattedTime = startDate.toLocaleTimeString("en-IN", {
                      hour: "2-digit",
                      minute: "2-digit",
                      hour12: true,
                    });

                    return (
                      <div
                        key={session.id}
                        className="p-4 rounded-brand-lg border border-border-subtle hover:border-border bg-background/60 hover:bg-background transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-text">
                              {session.class_types?.name}
                            </span>
                            <span className="text-[10px] px-2 py-0.5 rounded-brand-xs bg-surface-muted text-text font-semibold">
                              {session.class_types?.duration_minutes}m
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-3 text-xs text-muted">
                            <span className="flex items-center gap-1">
                              <Calendar className="w-3.5 h-3.5 text-secondary" />
                              {formattedDate}
                            </span>
                            <span>•</span>
                            <span className="flex items-center gap-1">
                              <Clock className="w-3.5 h-3.5 text-secondary" />
                              {formattedTime}
                            </span>
                            <span>•</span>
                            <span className="flex items-center gap-1">
                              <MapPin className="w-3.5 h-3.5 text-secondary" />
                              {session.room}
                            </span>
                          </div>
                        </div>

                        <Link
                          href={`/book?session=${session.id}`}
                          className="min-h-[44px] inline-flex items-center justify-center px-5 py-2 bg-primary hover:bg-primary-hover text-primary-foreground rounded-brand-pill text-xs font-semibold uppercase tracking-wider text-center transition-colors duration-fast whitespace-nowrap"
                        >
                          Book Spot
                        </Link>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="text-center py-8 bg-background rounded-brand-lg border border-dashed border-border">
                  <p className="text-xs text-muted">
                    No open public sessions scheduled this week. Check the general calendar
                    or book a private 1-on-1 session.
                  </p>
                  <Link
                    href="/book"
                    className="mt-3 min-h-[44px] inline-flex items-center justify-center px-5 py-2 bg-primary hover:bg-primary-hover text-primary-foreground rounded-brand-pill text-xs uppercase tracking-wider font-semibold transition-colors"
                  >
                    View All Studio Classes
                  </Link>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Back to all trainers footer link */}
      <section className="py-12 border-t border-border-subtle text-center">
        <Link
          href="/trainers"
          className="min-h-[44px] inline-flex items-center gap-2 text-xs uppercase tracking-widest text-muted hover:text-primary font-semibold transition-colors"
        >
          <ArrowLeft className="w-4 h-4" /> Back to All Shala Teachers
        </Link>
      </section>
    </div>
  );
}
