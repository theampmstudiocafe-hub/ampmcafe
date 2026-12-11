"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import {
  Sparkles,
  Calendar,
  Clock,
  MapPin,
  Users,
  ArrowRight,
  CheckCircle2,
  Ticket,
  ShieldCheck,
} from "lucide-react";

interface EventItem {
  id: string;
  title: string;
  slug: string;
  description: string;
  start_time: string;
  end_time: string;
  location: string;
  capacity: number;
  price_inr: number;
  image_url: string;
}

export default function EventsPage() {
  const [events, setEvents] = useState<EventItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedEvent, setSelectedEvent] = useState<EventItem | null>(null);
  const [reservationSuccess, setReservationSuccess] = useState(false);

  useEffect(() => {
    async function fetchEvents() {
      try {
        const res = await fetch("/api/content/events");
        const json = await res.json();
        if (json.events) {
          setEvents(json.events);
        }
      } catch (err) {
        console.error("Failed to load events", err);
      } finally {
        setLoading(false);
      }
    }
    fetchEvents();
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
                "url('https://images.unsplash.com/photo-1518611012118-696072aa579a?q=80&w=2000&auto=format&fit=crop')",
            }}
          />
        </div>
        <div className="relative max-w-4xl mx-auto text-center space-y-6">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-brand-pill bg-accent/20 text-accent text-xs font-semibold uppercase tracking-widest border border-accent/35">
            <Sparkles className="w-3.5 h-3.5" />
            Shala Immersions &amp; Workshops
          </div>
          <h1 className="text-fluid-display font-heading font-bold text-surface">
            Sacred Gatherings &amp; <br className="hidden sm:inline" />
            <span className="italic font-medium text-accent">Sound Journeys</span>
          </h1>
          <p className="max-w-2xl mx-auto text-secondary-soft/90 text-base md:text-lg leading-relaxed">
            Go deeper than a regular drop-in class. Explore Full Moon Sound Baths,
            biomechanics intensives, breathwork ceremonies, and conscious café popups.
          </p>

          <div className="pt-2 flex flex-wrap items-center justify-center gap-4 sm:gap-6 text-xs uppercase tracking-wider text-secondary-soft/80">
            <span className="flex items-center gap-1.5">
              <Users className="w-4 h-4 text-accent" /> Intimate Group Capacities
            </span>
            <span className="hidden sm:inline text-secondary">•</span>
            <span className="flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-accent" /> Koregaon Park Studio &amp; Zen Terrace
            </span>
            <span className="hidden sm:inline text-secondary">•</span>
            <span className="flex items-center gap-1.5">
              <Ticket className="w-4 h-4 text-accent" /> All-Inclusive Ticket Passes
            </span>
          </div>
        </div>
      </section>

      {/* Events Listing */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 py-14 sm:py-20">
        {loading ? (
          <div className="py-20 text-center">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
            <p className="mt-3 text-sm text-muted">
              Loading upcoming immersions...
            </p>
          </div>
        ) : events.length === 0 ? (
          <div className="text-center py-20 bg-surface rounded-brand-xl border border-dashed border-border p-8">
            <Calendar className="w-10 h-10 text-muted mx-auto mb-3" />
            <h3 className="text-lg font-heading font-semibold text-text">
              No Special Workshops Scheduled This Week
            </h3>
            <p className="text-xs sm:text-sm text-muted mt-1 max-w-sm mx-auto">
              Our weekly classes run daily. New sound bath and immersion dates are
              released every Monday.
            </p>
            <Link
              href="/book"
              className="mt-5 min-h-[44px] inline-flex items-center justify-center px-6 py-2.5 bg-primary hover:bg-primary-hover text-primary-foreground rounded-brand-pill text-xs uppercase tracking-wider font-semibold transition-colors duration-fast"
            >
              Browse Daily Class Schedule
            </Link>
          </div>
        ) : (
          <div className="space-y-10 sm:space-y-12">
            {events.map((event) => {
              const startDate = new Date(event.start_time);
              const endDate = new Date(event.end_time);
              const formattedDate = startDate.toLocaleDateString("en-IN", {
                weekday: "long",
                month: "short",
                day: "numeric",
                year: "numeric",
              });
              const formattedTime = `${startDate.toLocaleTimeString("en-IN", {
                hour: "2-digit",
                minute: "2-digit",
                hour12: true,
              })} - ${endDate.toLocaleTimeString("en-IN", {
                hour: "2-digit",
                minute: "2-digit",
                hour12: true,
              })}`;

              return (
                <div
                  key={event.id}
                  className="bg-surface rounded-brand-xl overflow-hidden border border-border-subtle shadow-brand-sm hover:shadow-brand-md transition-all duration-normal grid grid-cols-1 lg:grid-cols-12"
                >
                  {/* Event Image */}
                  <div className="lg:col-span-5 relative min-h-[260px] lg:min-h-full bg-surface-muted overflow-hidden">
                    <img
                      src={
                        event.image_url ||
                        "https://images.unsplash.com/photo-1518611012118-696072aa579a?q=80&w=1000&auto=format&fit=crop"
                      }
                      alt={event.title}
                      className="w-full h-full object-cover hover:scale-105 transition-transform duration-slow ease-studio-out"
                    />
                    <div className="absolute top-4 left-4 bg-surface-dark/85 backdrop-blur-md px-3.5 py-1.5 rounded-brand-pill text-xs font-semibold text-accent flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5" />
                      Special Immersion
                    </div>
                  </div>

                  {/* Event Details */}
                  <div className="lg:col-span-7 p-6 sm:p-8 md:p-10 flex flex-col justify-between space-y-6">
                    <div>
                      {/* Meta badges */}
                      <div className="flex flex-wrap items-center gap-3 text-xs text-muted mb-3">
                        <span className="flex items-center gap-1 font-semibold text-primary bg-accent-soft px-2.5 py-1 rounded-brand-pill border border-accent/30">
                          <Calendar className="w-3.5 h-3.5" /> {formattedDate}
                        </span>
                        <span className="flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-secondary" /> {formattedTime}
                        </span>
                        <span className="flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-secondary" /> {event.location}
                        </span>
                      </div>

                      <h2 className="text-2xl md:text-3xl font-heading font-bold text-text mb-3">
                        {event.title}
                      </h2>

                      <p className="text-muted text-xs md:text-sm leading-relaxed mb-6">
                        {event.description}
                      </p>

                      <div className="flex flex-wrap items-center gap-4 sm:gap-6 text-xs text-muted border-y border-border-subtle py-3">
                        <span className="flex items-center gap-1.5">
                          <Users className="w-4 h-4 text-secondary" />
                          Limited to <strong className="font-semibold text-text">{event.capacity} seats</strong>
                        </span>
                        <span className="hidden sm:inline text-border">•</span>
                        <span className="flex items-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4 text-success" />
                          Mats &amp; Sound Props Provided
                        </span>
                      </div>
                    </div>

                    {/* Bottom Pricing & Reserve CTA */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2">
                      <div>
                        <span className="text-[11px] uppercase tracking-wider text-muted">
                          Investment / Person
                        </span>
                        <p className="text-2xl font-heading font-bold text-text">
                          ₹{event.price_inr}
                        </p>
                      </div>

                      <div className="flex items-center gap-3">
                        <Button
                          type="button"
                          variant="primary"
                          onClick={() => {
                            setSelectedEvent(event);
                            setReservationSuccess(false);
                          }}
                          className="rounded-brand-pill text-xs uppercase tracking-widest"
                        >
                          Reserve Spot <ArrowRight className="w-4 h-4" />
                        </Button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Private Event Hosting Callout */}
      <section className="bg-surface-muted/60 border-t border-border-subtle py-16 sm:py-20 px-4 sm:px-6">
        <div className="max-w-4xl mx-auto text-center space-y-6">
          <span className="text-overline text-primary">
            Host at THE AM:PM STUDIO
          </span>
          <h2 className="text-fluid-h2 font-heading font-bold text-text">
            Host Your Private Workshop or Corporate Retreat
          </h2>
          <p className="text-sm text-muted leading-relaxed max-w-xl mx-auto">
            Our 2,400 sq.ft teakwood shala and lush garden café courtyard are available
            for mindful corporate offsites, sound healing events, and wellness brand launches.
          </p>
          <div className="pt-2">
            <Link
              href="/contact?subject=Private Space & Workshop Hosting"
              className="min-h-[44px] px-7 py-3 bg-primary hover:bg-primary-hover text-primary-foreground rounded-brand-pill text-xs uppercase tracking-widest font-semibold transition-colors duration-fast inline-flex items-center gap-2 shadow-brand-xs"
            >
              Inquire About Space Hire <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* Event Reservation Modal */}
      <Modal
        open={Boolean(selectedEvent)}
        onClose={() => setSelectedEvent(null)}
        title={selectedEvent?.title || "Reserve Workshop Ticket"}
        maxWidthClass="max-w-lg"
      >
        {selectedEvent && (
          reservationSuccess ? (
            <div className="text-center py-4 space-y-4">
              <div className="w-14 h-14 bg-success-soft text-success rounded-full flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <h3 className="text-2xl font-heading font-bold text-text">
                Spot Reserved!
              </h3>
              <p className="text-xs sm:text-sm text-muted leading-relaxed max-w-sm mx-auto">
                We&apos;ve reserved your spot for <strong className="text-text">{selectedEvent.title}</strong>.
                A confirmation SMS &amp; WhatsApp reminder will be sent to your phone.
              </p>
              <div className="p-4 rounded-brand-lg bg-background border border-border-subtle text-xs text-muted text-left space-y-1">
                <div><strong className="text-text">Location:</strong> {selectedEvent.location}</div>
                <div><strong className="text-text">Ticket:</strong> ₹{selectedEvent.price_inr} (Payable at front desk or Razorpay link)</div>
              </div>
              <Button
                type="button"
                variant="primary"
                fullWidth
                onClick={() => setSelectedEvent(null)}
                className="rounded-brand-pill text-xs uppercase tracking-widest mt-2"
              >
                Done
              </Button>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="space-y-1 pr-8">
                <span className="text-overline text-primary">
                  Reserve Workshop Ticket
                </span>
                <h3 className="text-xl font-heading font-bold text-text">
                  {selectedEvent.title}
                </h3>
                <p className="text-xs text-muted">
                  {selectedEvent.location} • ₹{selectedEvent.price_inr}
                </p>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setReservationSuccess(true);
                }}
                className="space-y-4 pt-2"
              >
                <Input
                  label="Full Name *"
                  type="text"
                  required
                  placeholder="e.g. Priya Sharma"
                />

                <Input
                  label="Email Address *"
                  type="email"
                  required
                  placeholder="priya@example.com"
                />

                <Input
                  label="Phone Number (for WhatsApp pass & reminder) *"
                  type="tel"
                  required
                  placeholder="+91 98230 12345"
                />

                <div className="pt-2">
                  <Button
                    type="submit"
                    variant="accent"
                    fullWidth
                    className="rounded-brand-pill text-xs uppercase tracking-widest font-bold"
                  >
                    Confirm Reservation <ArrowRight className="w-4 h-4" />
                  </Button>
                  <p className="text-[11px] text-muted text-center mt-2.5 flex items-center justify-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5 text-muted" />
                    Zero spam guarantee • 100% encrypted &amp; private
                  </p>
                </div>
              </form>
            </div>
          )
        )}
      </Modal>
    </div>
  );
}
