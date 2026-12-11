import React from "react";
import Link from "next/link";
import { MapPin, Phone, Instagram, Clock } from "lucide-react";
import { BrandLogo } from "@/components/ui/BrandLogo";

export function Footer() {
  return (
    <footer className="bg-surface-dark text-background pt-14 pb-10 pb-safe border-t border-surface/10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-10 pb-10 border-b border-surface/10">
          {/* Brand Info */}
          <div className="lg:col-span-2 space-y-4">
            <div className="flex items-center gap-3.5">
              <BrandLogo variant="dark" size="md" />
              <div>
                <span className="block text-xl font-heading font-bold text-surface tracking-tight">
                  THE AM:PM STUDIO
                </span>
                <span className="block text-[10px] tracking-[0.2em] uppercase font-semibold text-accent">
                  YOGA STUDIO &amp; NOURISH CAFÉ • PUNE
                </span>
              </div>
            </div>

            <p className="text-sm text-secondary-soft/85 leading-relaxed max-w-sm">
              Morning movement meets evening stillness in Koregaon Park, Pune. From sunrise dynamic vinyasa and ceremonial matcha to sunset sound baths and restorative herbal elixirs.
            </p>

            <div className="flex items-center gap-3 pt-1">
              <a
                href="https://instagram.com"
                target="_blank"
                rel="noreferrer"
                aria-label="Follow THE AM:PM STUDIO on Instagram"
                className="min-w-[44px] min-h-[44px] rounded-brand-md bg-surface/10 hover:bg-primary text-background hover:text-primary-foreground flex items-center justify-center transition-colors duration-fast"
              >
                <Instagram className="w-5 h-5" />
              </a>
              <a
                href="https://whatsapp.com"
                target="_blank"
                rel="noreferrer"
                className="min-h-[44px] px-4 py-2 rounded-brand-md bg-primary/80 hover:bg-primary text-primary-foreground text-xs font-semibold flex items-center gap-1.5 transition-colors duration-fast"
              >
                <span>WhatsApp Community</span>
              </a>
            </div>
          </div>

          {/* Quick Links: Yoga Studio */}
          <div className="space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-accent">
              Yoga Studio
            </h2>
            <ul className="space-y-1 text-sm text-secondary-soft/85">
              <li>
                <Link href="/book" className="min-h-[44px] inline-flex items-center hover:text-surface transition-colors duration-fast">
                  Book A Class
                </Link>
              </li>
              <li>
                <Link href="/packs" className="min-h-[44px] inline-flex items-center hover:text-surface transition-colors duration-fast">
                  Class Packs &amp; Pricing
                </Link>
              </li>
              <li>
                <Link href="/trainers" className="min-h-[44px] inline-flex items-center hover:text-surface transition-colors duration-fast">
                  Our Teachers &amp; Lineage
                </Link>
              </li>
              <li>
                <Link href="/events" className="min-h-[44px] inline-flex items-center hover:text-surface transition-colors duration-fast">
                  Sound Baths &amp; Events
                </Link>
              </li>
              <li>
                <Link href="/signup" className="min-h-[44px] inline-flex items-center hover:text-surface transition-colors duration-fast">
                  Claim Free Trial Class
                </Link>
              </li>
            </ul>
          </div>

          {/* Quick Links: Courtyard Café */}
          <div className="space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-accent">
              Nourish Café
            </h2>
            <ul className="space-y-1 text-sm text-secondary-soft/85">
              <li>
                <Link href="/menu" className="min-h-[44px] inline-flex items-center hover:text-surface transition-colors duration-fast">
                  Nourish Bowls &amp; Tartines
                </Link>
              </li>
              <li>
                <Link href="/menu" className="min-h-[44px] inline-flex items-center hover:text-surface transition-colors duration-fast">
                  Ceremonial Matcha &amp; Elixirs
                </Link>
              </li>
              <li>
                <Link href="/menu" className="min-h-[44px] inline-flex items-center hover:text-surface transition-colors duration-fast">
                  Guilt-Free Raw Desserts
                </Link>
              </li>
              <li>
                <Link href="/about" className="min-h-[44px] inline-flex items-center hover:text-surface transition-colors duration-fast">
                  Courtyard Garden Space
                </Link>
              </li>
            </ul>
          </div>

          {/* Location & Timings */}
          <div className="space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-accent">
              Pune Location &amp; Hours
            </h2>
            <div className="space-y-3 text-sm text-secondary-soft/85">
              <div className="flex items-start gap-2">
                <MapPin className="w-4 h-4 text-accent shrink-0 mt-1" />
                <span>Lane 6, South Main Road, Koregaon Park, Pune 411001</span>
              </div>
              <div className="flex items-start gap-2">
                <Clock className="w-4 h-4 text-secondary shrink-0 mt-1" />
                <div>
                  <p><strong>Shala:</strong> 6:30 AM – 8:30 PM</p>
                  <p><strong>Café:</strong> 7:30 AM – 10:00 PM</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Phone className="w-4 h-4 text-accent shrink-0" />
                <span>+91 98230 12345</span>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom copyright & subtle Login link */}
        <div className="pt-6 flex flex-col sm:flex-row items-center justify-between text-xs text-secondary/90 gap-3">
          <p>© {new Date().getFullYear()} THE AM:PM STUDIO (Pune). All rights reserved.</p>
          <div className="flex items-center gap-5">
            <Link href="/about" className="min-h-[44px] inline-flex items-center hover:text-surface transition-colors duration-fast">
              Philosophy
            </Link>
            <Link href="/contact" className="min-h-[44px] inline-flex items-center hover:text-surface transition-colors duration-fast">
              Contact
            </Link>
            <Link href="/login" className="min-h-[44px] inline-flex items-center text-secondary-soft hover:text-surface transition-colors duration-fast">
              Login
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
