"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Sparkles,
  ArrowRight,
  Leaf,
  ShieldCheck,
  Heart,
  ChevronDown,
  Building,
  CheckCircle2,
  TreePine,
  Sun,
  Flame,
} from "lucide-react";

export default function AboutPage() {
  const [openFaq, setOpenFaq] = useState<number | null>(null);

  const faqs = [
    {
      q: "I have never practiced yoga before. Can I attend?",
      a: "Absolutely. Over 40% of our members began their journey here. Our teachers offer continuous anatomical modifications and beginner variations in every class. We also recommend starting with Yin Yoga or Vinyasa Foundations.",
    },
    {
      q: "What should I bring to my first class?",
      a: "Wear comfortable, breathable clothing that allows full range of motion. We provide high-density non-slip eco mats, cork blocks, bolsters, and organic cotton straps free of charge. Water bottles can be refilled at our filtered alkaline station.",
    },
    {
      q: "How does the complimentary Free Trial work?",
      a: "Every verified new member is entitled to one free class session. Simply create your account, navigate to the class schedule, toggle 'Use Free Trial', and select your preferred slot. No payment details required.",
    },
    {
      q: "Is Nourish Café open to visitors who aren't taking a yoga class?",
      a: "Yes! The café and garden veranda are open to the general public from 7:30 AM to 10:00 PM daily. Many Pune remote workers and wellness enthusiasts drop by for matcha, artisanal sourdough, and conscious meals.",
    },
    {
      q: "What is your cancellation policy for yoga classes?",
      a: "You can cancel any booking up to 12 hours before the class start time to receive a full automatic credit refund back into your pack ledger. Cancellations within the 12-hour window forfeit the class credit.",
    },
  ];

  return (
    <div className="min-h-dvh bg-background text-text">
      {/* Hero Header */}
      <section className="relative pt-20 pb-16 sm:pt-28 sm:pb-24 px-4 sm:px-6 bg-surface-dark text-background overflow-hidden">
        <div className="absolute inset-0 opacity-20" aria-hidden="true">
          <div
            className="w-full h-full bg-cover bg-center"
            style={{
              backgroundImage:
                "url('https://images.unsplash.com/photo-1545205597-3d9d02c29597?q=80&w=2000&auto=format&fit=crop')",
            }}
          />
        </div>
        <div className="relative max-w-4xl mx-auto text-center space-y-6">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-brand-pill bg-accent/20 text-accent text-xs font-semibold uppercase tracking-widest border border-accent/35">
            <Sparkles className="w-3.5 h-3.5" />
            Our Sanctuary &amp; Philosophy
          </div>
          <h1 className="text-fluid-display font-heading font-bold text-surface">
            Where Stillness Meets <br className="hidden sm:inline" />
            <span className="italic font-medium text-accent">Wholesome Nourishment</span>
          </h1>
          <p className="max-w-2xl mx-auto text-secondary-soft/90 text-base md:text-lg leading-relaxed">
            Founded under the lush frangipani and banyan canopies of Koregaon Park,
            THE AM:PM STUDIO is a sacred convergence of morning vitality, evening stillness,
            and restorative plant cuisine.
          </p>
        </div>
      </section>

      {/* Origin Story */}
      <section className="max-w-5xl mx-auto px-4 sm:px-6 py-16 sm:py-20">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-10 md:gap-12 items-center">
          <div className="space-y-6">
            <span className="text-overline text-primary">
              The Genesis
            </span>
            <h2 className="text-fluid-h2 font-heading font-bold text-text leading-snug">
              AM Movement. PM Stillness.
            </h2>
            <div className="text-muted text-sm leading-relaxed space-y-4">
              <p>
                In 2021, we noticed how divided wellness culture had become. People would
                rush through high-intensity workouts in cold fitness studios, only to grab
                ultra-processed smoothies loaded with artificial syrups on the street.
              </p>
              <p>
                We dreamed of something rooted, unhurried, and unified: <strong className="text-text">THE AM:PM STUDIO</strong>.
                AM for solar energy, breath of vitality, dynamic vinyasa, and ceremonial matcha.
                PM for lunar stillness, restorative yin, quartz sound baths, and soothing adaptogenic tonics.
              </p>
              <p>
                Koregaon Park, with its leafy lanes and serene creative spirit, was the
                natural home for this sanctuary.
              </p>
            </div>
          </div>

          <div className="relative">
            <div className="rounded-brand-xl overflow-hidden shadow-brand-lg border border-border-subtle aspect-[4/3] bg-surface-muted">
              <img
                src="https://images.unsplash.com/photo-1506126613408-eca07ce68773?q=80&w=1000&auto=format&fit=crop"
                alt="Shala studio interior"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="absolute -bottom-6 -left-6 bg-surface-dark text-background p-6 rounded-brand-lg shadow-brand-lg max-w-xs hidden sm:block border border-surface/10">
              <p className="text-xs font-heading italic text-accent leading-relaxed">
                &ldquo;We do not practice yoga to get good at yoga. We practice yoga to get
                good at living.&rdquo;
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Spatial Architecture */}
      <section className="bg-surface-muted/60 border-y border-border-subtle py-16 sm:py-20 px-4 sm:px-6">
        <div className="max-w-6xl mx-auto space-y-12">
          <div className="text-center max-w-2xl mx-auto">
            <span className="text-overline text-primary">
              Spatial Design
            </span>
            <h2 className="text-fluid-h2 font-heading font-bold text-text mt-2">
              Spaces Designed for Nervous System Calm
            </h2>
            <p className="text-sm text-muted mt-3">
              Every detail—from the acoustically tuned plaster walls to the reclaimed
              hardwood—was selected to naturally ground cortisol levels.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 sm:gap-8">
            <div className="bg-surface p-7 sm:p-8 rounded-brand-xl border border-border-subtle shadow-brand-sm space-y-4">
              <div className="w-12 h-12 rounded-brand-lg bg-accent-soft text-primary flex items-center justify-center">
                <TreePine className="w-6 h-6" />
              </div>
              <h3 className="text-xl font-heading font-bold text-text">Reclaimed Teak Shala</h3>
              <p className="text-xs text-muted leading-relaxed">
                Our main movement floor is engineered with multi-layer sprung subflooring
                and vintage Nagpur teak, delivering optimum impact absorption for spinal
                and joint longevity.
              </p>
            </div>

            <div className="bg-surface p-7 sm:p-8 rounded-brand-xl border border-border-subtle shadow-brand-sm space-y-4">
              <div className="w-12 h-12 rounded-brand-lg bg-success-soft text-success flex items-center justify-center">
                <Sun className="w-6 h-6" />
              </div>
              <h3 className="text-xl font-heading font-bold text-text">Garden Veranda &amp; Courtyard</h3>
              <p className="text-xs text-muted leading-relaxed">
                An open-air shaded haven shaded by 40-year-old foliage. Members gather
                post-class to sip cold-pressed elixirs, work on laptops, or engage in
                communal conversations.
              </p>
            </div>

            <div className="bg-surface p-7 sm:p-8 rounded-brand-xl border border-border-subtle shadow-brand-sm space-y-4">
              <div className="w-12 h-12 rounded-brand-lg bg-primary-soft text-primary flex items-center justify-center">
                <Flame className="w-6 h-6" />
              </div>
              <h3 className="text-xl font-heading font-bold text-text">Zen Sound Room</h3>
              <p className="text-xs text-muted leading-relaxed">
                Dedicated sound acoustic chamber equipped with 432Hz frosted quartz singing
                bowls, symphonic German gongs, and ambient warm lighting for deep
                pranayama retreats.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Sustainable Values */}
      <section className="py-16 sm:py-20 px-4 sm:px-6 max-w-5xl mx-auto">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <span className="text-overline text-primary">
            Our Commitments
          </span>
          <h2 className="text-fluid-h2 font-heading font-bold text-text mt-2">
            Conscious Stewardship in Pune
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-5 sm:gap-6">
          <div className="p-6 rounded-brand-lg border border-border-subtle bg-surface shadow-brand-xs space-y-2">
            <span className="text-2xl">🌱</span>
            <h4 className="font-heading font-bold text-text text-base">Zero Single-Use Plastic</h4>
            <p className="text-caption text-muted leading-relaxed">
              Glass, terracotta, and compostable areca palm serveware throughout the studio and café.
            </p>
          </div>

          <div className="p-6 rounded-brand-lg border border-border-subtle bg-surface shadow-brand-xs space-y-2">
            <span className="text-2xl">🌾</span>
            <h4 className="font-heading font-bold text-text text-base">Sahyadri Farm Direct</h4>
            <p className="text-caption text-muted leading-relaxed">
              We partner directly with small regenerative farms in Mulshi, eliminating middlemen.
            </p>
          </div>

          <div className="p-6 rounded-brand-lg border border-border-subtle bg-surface shadow-brand-xs space-y-2">
            <span className="text-2xl">🧘</span>
            <h4 className="font-heading font-bold text-text text-base">Organic Mat Care</h4>
            <p className="text-caption text-muted leading-relaxed">
              All shala equipment is sanitized with organic tea tree and lavender hydrosols.
            </p>
          </div>

          <div className="p-6 rounded-brand-lg border border-border-subtle bg-surface shadow-brand-xs space-y-2">
            <span className="text-2xl">♻️</span>
            <h4 className="font-heading font-bold text-text text-base">Wet Waste Composting</h4>
            <p className="text-caption text-muted leading-relaxed">
              100% of café kitchen organic scraps are composted and returned to local soil.
            </p>
          </div>
        </div>
      </section>

      {/* Frequently Asked Questions */}
      <section className="bg-surface-muted/60 border-t border-border-subtle py-16 sm:py-20 px-4 sm:px-6">
        <div className="max-w-3xl mx-auto space-y-8">
          <div className="text-center">
            <span className="text-overline text-primary">
              Got Questions?
            </span>
            <h2 className="text-fluid-h2 font-heading font-bold text-text mt-2">
              Frequently Asked Questions
            </h2>
          </div>

          <div className="space-y-3">
            {faqs.map((faq, idx) => (
              <div
                key={idx}
                className="bg-surface rounded-brand-lg border border-border-subtle overflow-hidden shadow-brand-xs transition-colors"
              >
                <button
                  type="button"
                  onClick={() => setOpenFaq(openFaq === idx ? null : idx)}
                  className="w-full min-h-[44px] p-5 text-left flex items-center justify-between gap-4 font-heading text-text text-base md:text-lg font-semibold hover:text-primary transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
                >
                  <span>{faq.q}</span>
                  <ChevronDown
                    className={`w-4 h-4 text-muted transition-transform duration-normal flex-shrink-0 ${
                      openFaq === idx ? "rotate-180 text-primary" : ""
                    }`}
                  />
                </button>
                {openFaq === idx && (
                  <div className="px-5 pb-5 text-xs sm:text-sm text-muted leading-relaxed border-t border-border-subtle/70 pt-3">
                    {faq.a}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Bottom CTA */}
      <section className="py-16 sm:py-20 px-4 sm:px-6 max-w-5xl mx-auto">
        <div className="bg-surface-dark text-background rounded-brand-xl p-8 md:p-14 text-center space-y-6 shadow-brand-lg">
          <span className="text-overline text-accent">
            Begin Your Sadhana
          </span>
          <h2 className="text-fluid-h1 font-heading font-bold text-surface">
            Step Inside the Shala
          </h2>
          <p className="max-w-xl mx-auto text-sm text-secondary-soft/85 leading-relaxed">
            Take your complimentary trial class, taste our ceremonial matcha, and discover
            your new daily sanctuary in Koregaon Park.
          </p>
          <div className="pt-2 flex flex-col sm:flex-row gap-3 justify-center">
            <Link
              href="/book"
              className="min-h-[44px] px-7 py-3 bg-accent hover:bg-accent-hover text-text font-bold rounded-brand-pill text-xs uppercase tracking-widest transition-colors duration-fast shadow-brand-md inline-flex items-center justify-center gap-2"
            >
              Book Complimentary Class <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/menu"
              className="min-h-[44px] px-6 py-3 border border-surface/25 hover:border-surface/50 text-background font-semibold rounded-brand-pill text-xs uppercase tracking-widest transition-colors duration-fast hover:bg-surface/10 inline-flex items-center justify-center"
            >
              Explore Café Menu
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
