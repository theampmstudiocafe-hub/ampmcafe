"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Input, Textarea, Select } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import {
  MapPin,
  Clock,
  Phone,
  Mail,
  MessageSquare,
  ArrowRight,
  CheckCircle2,
  Sparkles,
  ShieldCheck,
  Compass,
} from "lucide-react";

export default function ContactPage() {
  const [submitted, setSubmitted] = useState(false);
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    phone: "",
    subject: "General Studio Inquiry",
    message: "",
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
  };

  return (
    <div className="min-h-dvh bg-background text-text">
      {/* Header Banner */}
      <section className="relative pt-20 pb-16 sm:pt-28 sm:pb-20 px-4 sm:px-6 bg-surface-dark text-background overflow-hidden">
        <div className="absolute inset-0 opacity-20" aria-hidden="true">
          <div
            className="w-full h-full bg-cover bg-center"
            style={{
              backgroundImage:
                "url('https://images.unsplash.com/photo-1540420773420-3366772f4999?q=80&w=2000&auto=format&fit=crop')",
            }}
          />
        </div>
        <div className="relative max-w-4xl mx-auto text-center space-y-6">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-brand-pill bg-accent/20 text-accent text-xs font-semibold uppercase tracking-widest border border-accent/35">
            <Sparkles className="w-3.5 h-3.5" />
            Connect With Us
          </div>
          <h1 className="text-fluid-display font-heading font-bold text-surface">
            Visit THE AM:PM STUDIO in <br className="hidden sm:inline" />
            <span className="italic font-medium text-accent">Koregaon Park</span>
          </h1>
          <p className="max-w-2xl mx-auto text-secondary-soft/90 text-base md:text-lg leading-relaxed">
            We welcome you to drop into our tranquil space in Pune. Speak to our front desk,
            inquire about private retreats, or chat directly via WhatsApp.
          </p>
        </div>
      </section>

      {/* Main Content Grid */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 py-12 sm:py-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
          {/* Contact Details & Location Column */}
          <div className="lg:col-span-5 space-y-6">
            <div className="bg-surface rounded-brand-xl p-6 sm:p-8 border border-border-subtle shadow-brand-sm space-y-6">
              <h2 className="text-2xl font-heading font-bold text-text">
                Studio &amp; Café Location
              </h2>

              <div className="space-y-5 text-xs text-muted">
                <div className="flex items-start gap-3.5">
                  <div className="w-9 h-9 rounded-brand-md bg-accent-soft text-primary flex items-center justify-center flex-shrink-0 mt-0.5">
                    <MapPin className="w-4 h-4" />
                  </div>
                  <div>
                    <strong className="block text-text font-semibold text-sm">
                      Address
                    </strong>
                    <p className="mt-0.5 leading-relaxed">
                      Lane 6, South Main Road, Koregaon Park,<br />
                      Pune, Maharashtra 411001, India
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3.5">
                  <div className="w-9 h-9 rounded-brand-md bg-success-soft text-success flex items-center justify-center flex-shrink-0 mt-0.5">
                    <Clock className="w-4 h-4" />
                  </div>
                  <div>
                    <strong className="block text-text font-semibold text-sm">
                      Operating Timings
                    </strong>
                    <p className="mt-0.5 leading-relaxed">
                      <strong className="text-text">Yoga Shala:</strong> Mon – Sun: 06:00 AM – 09:00 PM<br />
                      <strong className="text-text">Nourish Café:</strong> Mon – Sun: 07:30 AM – 10:00 PM
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3.5">
                  <div className="w-9 h-9 rounded-brand-md bg-primary-soft text-primary flex items-center justify-center flex-shrink-0 mt-0.5">
                    <Phone className="w-4 h-4" />
                  </div>
                  <div>
                    <strong className="block text-text font-semibold text-sm">
                      Phone &amp; Front Desk
                    </strong>
                    <p className="mt-0.5 leading-relaxed">
                      +91 98230 12345 / +91 (020) 2615 4321
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3.5">
                  <div className="w-9 h-9 rounded-brand-md bg-secondary-soft text-secondary flex items-center justify-center flex-shrink-0 mt-0.5">
                    <Mail className="w-4 h-4" />
                  </div>
                  <div>
                    <strong className="block text-text font-semibold text-sm">
                      Direct Email
                    </strong>
                    <p className="mt-0.5 leading-relaxed">
                      namaste@theampmstudio.com
                    </p>
                  </div>
                </div>
              </div>

              {/* Direct WhatsApp Callout */}
              <div className="pt-4 border-t border-border-subtle">
                <a
                  href="https://wa.me/919823012345?text=Hi%20THE%20AM%3APM%20STUDIO%20Pune,%20I'd%20like%20to%20inquire%20about%20a%20class..."
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[44px] w-full py-3 px-4 bg-success hover:bg-success-hover text-primary-foreground rounded-brand-lg text-xs uppercase tracking-wider font-semibold transition-colors duration-fast flex items-center justify-center gap-2 shadow-brand-xs"
                >
                  <MessageSquare className="w-4 h-4" /> Chat on WhatsApp Directly
                </a>
              </div>
            </div>

            {/* Neighborhood & Commute Guide */}
            <div className="bg-surface-muted/60 p-6 rounded-brand-xl border border-border-subtle space-y-3 text-xs text-muted">
              <h3 className="text-sm font-heading text-text font-bold flex items-center gap-2">
                <Compass className="w-4 h-4 text-primary" /> Getting Here
              </h3>
              <p className="leading-relaxed">
                Located just 3 minutes from Osho Teerth Park on peaceful Lane 6.
                Bicycle stands are available in the front garden. Valet parking is
                available for all morning and evening classes.
              </p>
            </div>
          </div>

          {/* Interactive Inquiry Form Column */}
          <div className="lg:col-span-7">
            <div className="bg-surface rounded-brand-xl p-6 sm:p-8 md:p-10 border border-border-subtle shadow-brand-sm">
              <div className="space-y-2 mb-8">
                <span className="text-overline text-primary">
                  Send a Message
                </span>
                <h2 className="text-2xl md:text-3xl font-heading font-bold text-text">
                  How Can We Support Your Practice?
                </h2>
                <p className="text-xs text-muted">
                  Our front desk responds to all messages within 2 to 4 business hours.
                </p>
              </div>

              {submitted ? (
                <div className="text-center py-12 space-y-4">
                  <div className="w-14 h-14 bg-success-soft text-success rounded-full flex items-center justify-center mx-auto">
                    <CheckCircle2 className="w-8 h-8" />
                  </div>
                  <h3 className="text-2xl font-heading font-bold text-text">
                    Message Received
                  </h3>
                  <p className="text-xs sm:text-sm text-muted max-w-sm mx-auto leading-relaxed">
                    Thank you, {formData.name || "Friend"}. Our team at THE AM:PM STUDIO in Koregaon Park has
                    received your inquiry and will be in touch shortly.
                  </p>
                  <Button
                    type="button"
                    variant="primary"
                    onClick={() => {
                      setSubmitted(false);
                      setFormData({
                        name: "",
                        email: "",
                        phone: "",
                        subject: "General Studio Inquiry",
                        message: "",
                      });
                    }}
                    className="mt-4 rounded-brand-pill text-xs uppercase tracking-wider"
                  >
                    Send Another Message
                  </Button>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Input
                      label="Your Full Name *"
                      type="text"
                      required
                      placeholder="e.g. Radhika Joshi"
                      value={formData.name}
                      onChange={(e) =>
                        setFormData({ ...formData, name: e.target.value })
                      }
                    />

                    <Input
                      label="Email Address *"
                      type="email"
                      required
                      placeholder="radhika@example.com"
                      value={formData.email}
                      onChange={(e) =>
                        setFormData({ ...formData, email: e.target.value })
                      }
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Input
                      label="Phone Number (Optional)"
                      type="tel"
                      placeholder="+91 98230 12345"
                      value={formData.phone}
                      onChange={(e) =>
                        setFormData({ ...formData, phone: e.target.value })
                      }
                    />

                    <Select
                      label="Topic / Interest"
                      value={formData.subject}
                      onChange={(e) =>
                        setFormData({ ...formData, subject: e.target.value })
                      }
                    >
                      <option value="General Studio Inquiry">
                        General Studio Inquiry
                      </option>
                      <option value="Complimentary Free Trial">
                        Complimentary Free Trial Question
                      </option>
                      <option value="Private 1-on-1 Session">
                        Private 1-on-1 Instruction
                      </option>
                      <option value="Corporate Retreat / Workshop Hosting">
                        Corporate Retreat / Space Hire
                      </option>
                      <option value="Café Catering & Events">
                        Café Catering &amp; Special Events
                      </option>
                    </Select>
                  </div>

                  <Textarea
                    label="Your Message *"
                    required
                    rows={4}
                    placeholder="Tell us about your practice, preferred timings, or any specific questions..."
                    value={formData.message}
                    onChange={(e) =>
                      setFormData({ ...formData, message: e.target.value })
                    }
                  />

                  <div className="pt-2">
                    <Button
                      type="submit"
                      variant="primary"
                      fullWidth
                      className="rounded-brand-pill text-xs uppercase tracking-widest"
                    >
                      Send Message <ArrowRight className="w-4 h-4" />
                    </Button>
                    <p className="text-[11px] text-muted text-center mt-2.5 flex items-center justify-center gap-1">
                      <ShieldCheck className="w-3.5 h-3.5 text-muted" />
                      We respect your privacy. No marketing lists or unsolicited messages.
                    </p>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Prominent Bottom Book Now Banner */}
      <section className="bg-surface-dark text-background py-16 px-4 sm:px-6">
        <div className="max-w-4xl mx-auto text-center space-y-6">
          <span className="text-overline text-accent">
            Ready to Begin?
          </span>
          <h2 className="text-fluid-h2 font-heading font-bold text-surface">
            Step Onto the Mat Today
          </h2>
          <p className="max-w-md mx-auto text-sm text-secondary-soft/85 leading-relaxed">
            Reserve your complimentary trial session or explore multi-class practice packs.
          </p>
          <div className="pt-2">
            <Link
              href="/book"
              className="min-h-[44px] px-8 py-3.5 bg-accent hover:bg-accent-hover text-text font-bold rounded-brand-pill text-xs uppercase tracking-widest transition-colors duration-fast shadow-brand-md inline-flex items-center gap-2"
            >
              Book Class Now <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
