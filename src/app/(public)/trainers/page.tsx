"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  Sparkles,
  ArrowRight,
  Instagram,
  Calendar,
  CheckCircle2,
  Heart,
  Award,
  BookOpen,
} from "lucide-react";

interface Trainer {
  id: string;
  name: string;
  slug: string;
  bio: string;
  story: string;
  specialties: string[];
  instagram_handle: string;
  media_urls: string[];
}

export default function TrainersPage() {
  const [trainers, setTrainers] = useState<Trainer[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchTrainers() {
      try {
        const res = await fetch("/api/content/trainers");
        const json = await res.json();
        if (json.trainers) {
          setTrainers(json.trainers);
        }
      } catch (err) {
        console.error("Failed to load trainers", err);
      } finally {
        setLoading(false);
      }
    }
    fetchTrainers();
  }, []);

  return (
    <div className="min-h-dvh bg-background text-text">
      {/* Hero Header */}
      <section className="relative pt-20 pb-16 sm:pt-28 sm:pb-20 px-4 sm:px-6 bg-surface-dark text-background overflow-hidden">
        <div className="absolute inset-0 opacity-20" aria-hidden="true">
          <div
            className="w-full h-full bg-cover bg-center"
            style={{
              backgroundImage:
                "url('https://images.unsplash.com/photo-1506126613408-eca07ce68773?q=80&w=2000&auto=format&fit=crop')",
            }}
          />
        </div>
        <div className="relative max-w-4xl mx-auto text-center space-y-6">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-brand-pill bg-accent/20 text-accent text-xs font-semibold uppercase tracking-widest border border-accent/35">
            <Sparkles className="w-3.5 h-3.5" />
            Our Shala Instructors
          </div>
          <h1 className="text-fluid-display font-heading font-bold text-surface">
            Guides Dedicated to Your <br className="hidden sm:inline" />
            <span className="italic font-medium text-accent">Inner Evolution</span>
          </h1>
          <p className="max-w-2xl mx-auto text-secondary-soft/90 text-base md:text-lg leading-relaxed">
            Our teachers hold deep reverence for traditional lineages while embracing
            functional biomechanics, somatic breathwork, and mindful presence.
          </p>

          <div className="pt-2 flex flex-wrap items-center justify-center gap-4 sm:gap-6 text-xs uppercase tracking-wider text-secondary-soft/80">
            <span className="flex items-center gap-1.5">
              <Award className="w-4 h-4 text-accent" /> 500+ Hour Certified
            </span>
            <span className="hidden sm:inline text-secondary">•</span>
            <span className="flex items-center gap-1.5">
              <Heart className="w-4 h-4 text-accent" /> Trauma-Informed
            </span>
            <span className="hidden sm:inline text-secondary">•</span>
            <span className="flex items-center gap-1.5">
              <BookOpen className="w-4 h-4 text-accent" /> Mysore &amp; Rishikesh Lineage
            </span>
          </div>
        </div>
      </section>

      {/* Trainers Directory Grid */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 py-14 sm:py-20">
        {loading ? (
          <div className="py-20 text-center">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
            <p className="mt-3 text-sm text-muted">Loading teachers...</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 sm:gap-10">
            {trainers.map((trainer) => (
              <div
                key={trainer.id}
                className="group bg-surface rounded-brand-xl overflow-hidden border border-border-subtle shadow-brand-sm hover:shadow-brand-md hover:border-primary/50 transition-all duration-normal flex flex-col justify-between"
              >
                <div>
                  {/* Portrait photo */}
                  <div className="relative h-80 w-full overflow-hidden bg-surface-muted">
                    <img
                      src={
                        trainer.media_urls?.[0] ||
                        "https://images.unsplash.com/photo-1594381898411-846e7d193883?q=80&w=800&auto=format&fit=crop"
                      }
                      alt={trainer.name}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-slow ease-studio-out"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-surface-dark/70 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-end p-6">
                      <span className="text-surface text-xs tracking-wide flex items-center gap-2 font-medium">
                        View Teacher Profile <ArrowRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </div>

                  {/* Body Content */}
                  <div className="p-6">
                    <div className="flex items-center justify-between mb-2">
                      <h3 className="text-xl font-heading font-bold text-text group-hover:text-primary transition-colors duration-fast">
                        {trainer.name}
                      </h3>
                      {trainer.instagram_handle && (
                        <a
                          href={`https://instagram.com/${trainer.instagram_handle.replace("@", "")}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-brand-sm text-muted hover:text-primary hover:bg-background transition-colors"
                          title="Instagram"
                        >
                          <Instagram className="w-4 h-4" />
                        </a>
                      )}
                    </div>

                    {/* Specialties Badges */}
                    <div className="flex flex-wrap gap-1.5 mb-4">
                      {trainer.specialties?.map((spec) => (
                        <span
                          key={spec}
                          className="px-2.5 py-0.5 rounded-brand-pill text-[10px] font-semibold tracking-wide uppercase bg-accent-soft text-primary border border-accent/30"
                        >
                          {spec}
                        </span>
                      ))}
                    </div>

                    <p className="text-xs text-muted leading-relaxed line-clamp-3">
                      {trainer.bio}
                    </p>
                  </div>
                </div>

                {/* Card Action Footer */}
                <div className="p-6 pt-0 space-y-3">
                  <div className="grid grid-cols-2 gap-2.5">
                    <Link
                      href={`/trainers/${trainer.slug}`}
                      className="min-h-[44px] px-4 py-2.5 border border-border hover:border-primary rounded-brand-md text-xs font-semibold text-text hover:text-primary text-center transition-colors duration-fast flex items-center justify-center"
                    >
                      Read Story
                    </Link>
                    <Link
                      href={`/book?trainer=${trainer.slug}`}
                      className="min-h-[44px] px-4 py-2.5 bg-primary hover:bg-primary-hover text-primary-foreground rounded-brand-md text-xs font-semibold text-center transition-colors duration-fast flex items-center justify-center gap-1.5"
                    >
                      <Calendar className="w-3.5 h-3.5" /> Book Class
                    </Link>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Teaching Standard Section */}
      <section className="bg-surface-muted/60 border-t border-border-subtle py-16 px-4 sm:px-6">
        <div className="max-w-5xl mx-auto">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <span className="text-overline text-primary">
              The Shala Standard
            </span>
            <h2 className="text-fluid-h2 font-heading font-bold text-text mt-2">
              Commitment to Authentic Teaching
            </h2>
            <p className="text-sm text-muted mt-3">
              We vet every instructor not just for asana capability, but for their
              somatic sensitivity, communication ethics, and dedication to personal sadhana.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 sm:gap-8">
            <div className="bg-surface p-6 rounded-brand-xl border border-border-subtle shadow-brand-xs">
              <h4 className="font-heading font-bold text-text text-lg mb-2">
                1. Individualized Adjustments
              </h4>
              <p className="text-xs text-muted leading-relaxed">
                Every body possesses unique skeletal architecture. Our teachers guide
                you with consent-based modifications, ensuring safe and sustainable
                growth.
              </p>
            </div>
            <div className="bg-surface p-6 rounded-brand-xl border border-border-subtle shadow-brand-xs">
              <h4 className="font-heading font-bold text-text text-lg mb-2">
                2. Somatic &amp; Nervous System Tone
              </h4>
              <p className="text-xs text-muted leading-relaxed">
                Beyond physical flexibility, our focus is the down-regulation of the
                sympathetic nervous system, restoring natural parasympathetic calm.
              </p>
            </div>
            <div className="bg-surface p-6 rounded-brand-xl border border-border-subtle shadow-brand-xs">
              <h4 className="font-heading font-bold text-text text-lg mb-2">
                3. Continuous Lineage Study
              </h4>
              <p className="text-xs text-muted leading-relaxed">
                Our team regularly retreats to traditional shalas in Mysore,
                Rishikesh, and Pune&apos;s renowned Iyengar institutes to refine their teaching craft.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-16 sm:py-20 px-4 sm:px-6 max-w-5xl mx-auto">
        <div className="bg-surface-dark text-background rounded-brand-xl p-8 md:p-14 text-center space-y-6 shadow-brand-lg">
          <span className="text-overline text-accent">
            Complimentary First Class
          </span>
          <h2 className="text-fluid-h1 font-heading font-bold text-surface">
            Meet Your Guide on the Mat
          </h2>
          <p className="max-w-xl mx-auto text-sm text-secondary-soft/85 leading-relaxed">
            Experience the difference of conscious instruction in our serene Koregaon
            Park shala. Claim your free trial class today.
          </p>
          <div className="pt-2 flex flex-col sm:flex-row gap-3 justify-center">
            <Link
              href="/book"
              className="min-h-[44px] px-7 py-3 bg-accent hover:bg-accent-hover text-text font-bold rounded-brand-pill text-xs uppercase tracking-widest transition-colors duration-fast shadow-brand-md inline-flex items-center justify-center gap-2"
            >
              Book Complimentary Class <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/packs"
              className="min-h-[44px] px-6 py-3 border border-surface/25 hover:border-surface/50 text-background font-semibold rounded-brand-pill text-xs uppercase tracking-widest transition-colors duration-fast hover:bg-surface/10 inline-flex items-center justify-center"
            >
              Explore Class Packs
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
