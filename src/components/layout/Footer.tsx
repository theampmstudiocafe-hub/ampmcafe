import React from "react";
import Link from "next/link";
import { MapPin, Phone, Mail, Instagram, Clock, Heart } from "lucide-react";

export function Footer() {
  return (
    <footer className="bg-studio-slate-dark text-studio-linen pt-14 pb-10 pb-safe border-t border-white/10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-10 pb-10 border-b border-white/10">
          {/* Brand Info */}
          <div className="lg:col-span-2 space-y-4">
            <div className="flex items-center gap-3">
              <div className="px-2.5 py-1.5 rounded-studio-md bg-stone-800 text-amber-300 flex items-center justify-center font-mono text-xs font-bold tracking-wider border border-stone-700">
                AM:PM
              </div>
              <div>
                <span className="block text-xl font-serif font-bold text-white tracking-tight">
                  THE AM:PM STUDIO
                </span>
                <span className="block text-[10px] tracking-[0.2em] uppercase font-semibold text-amber-300/90">
                  YOGA STUDIO &amp; NOURISH CAFÉ • PUNE
                </span>
              </div>
            </div>

            <p className="text-sm text-stone-300 leading-relaxed max-w-sm">
              Morning movement meets evening stillness in Koregaon Park, Pune. From sunrise dynamic vinyasa and ceremonial matcha to sunset sound baths and restorative herbal elixirs.
            </p>

            <div className="flex items-center gap-3 pt-1">
              <a
                href="https://instagram.com"
                target="_blank"
                rel="noreferrer"
                aria-label="Follow THE AM:PM STUDIO on Instagram"
                className="min-w-[44px] min-h-[44px] rounded-studio-md bg-white/10 hover:bg-studio-terracotta text-stone-200 hover:text-white flex items-center justify-center transition-colors duration-fast"
              >
                <Instagram className="w-5 h-5" />
              </a>
              <a
                href="https://whatsapp.com"
                target="_blank"
                rel="noreferrer"
                className="min-h-[44px] px-4 py-2 rounded-studio-md bg-studio-sage/40 hover:bg-studio-sage text-emerald-100 hover:text-white text-xs font-semibold flex items-center gap-1.5 transition-colors duration-fast"
              >
                <span>WhatsApp Community</span>
              </a>
            </div>
          </div>

          {/* Quick Links: Yoga Studio */}
          <div className="space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-amber-300">
              Yoga Studio
            </h2>
            <ul className="space-y-1 text-sm text-stone-300">
              <li>
                <Link href="/book" className="min-h-[44px] inline-flex items-center hover:text-white transition-colors duration-fast">
                  Book A Class
                </Link>
              </li>
              <li>
                <Link href="/packs" className="min-h-[44px] inline-flex items-center hover:text-white transition-colors duration-fast">
                  Class Packs &amp; Pricing
                </Link>
              </li>
              <li>
                <Link href="/trainers" className="min-h-[44px] inline-flex items-center hover:text-white transition-colors duration-fast">
                  Our Teachers &amp; Lineage
                </Link>
              </li>
              <li>
                <Link href="/events" className="min-h-[44px] inline-flex items-center hover:text-white transition-colors duration-fast">
                  Sound Baths &amp; Events
                </Link>
              </li>
              <li>
                <Link href="/signup" className="min-h-[44px] inline-flex items-center hover:text-white transition-colors duration-fast">
                  Claim Free Trial Class
                </Link>
              </li>
            </ul>
          </div>

          {/* Quick Links: Courtyard Café */}
          <div className="space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-amber-300">
              Nourish Café
            </h2>
            <ul className="space-y-1 text-sm text-stone-300">
              <li>
                <Link href="/menu" className="min-h-[44px] inline-flex items-center hover:text-white transition-colors duration-fast">
                  Nourish Bowls &amp; Tartines
                </Link>
              </li>
              <li>
                <Link href="/menu" className="min-h-[44px] inline-flex items-center hover:text-white transition-colors duration-fast">
                  Ceremonial Matcha &amp; Elixirs
                </Link>
              </li>
              <li>
                <Link href="/menu" className="min-h-[44px] inline-flex items-center hover:text-white transition-colors duration-fast">
                  Guilt-Free Raw Desserts
                </Link>
              </li>
              <li>
                <Link href="/about" className="min-h-[44px] inline-flex items-center hover:text-white transition-colors duration-fast">
                  Courtyard Garden Space
                </Link>
              </li>
            </ul>
          </div>

          {/* Location & Timings */}
          <div className="space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-amber-300">
              Pune Location &amp; Hours
            </h2>
            <div className="space-y-3 text-sm text-stone-300">
              <div className="flex items-start gap-2">
                <MapPin className="w-4 h-4 text-studio-terracotta shrink-0 mt-1" />
                <span>Lane 6, South Main Road, Koregaon Park, Pune 411001</span>
              </div>
              <div className="flex items-start gap-2">
                <Clock className="w-4 h-4 text-emerald-400 shrink-0 mt-1" />
                <div>
                  <p><strong>Shala:</strong> 6:30 AM – 8:30 PM</p>
                  <p><strong>Café:</strong> 7:30 AM – 10:00 PM</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Phone className="w-4 h-4 text-amber-300 shrink-0" />
                <span>+91 98230 12345</span>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom copyright & subtle Login link */}
        <div className="pt-6 flex flex-col sm:flex-row items-center justify-between text-xs text-stone-400 gap-3">
          <p>© {new Date().getFullYear()} THE AM:PM STUDIO (Pune). All rights reserved.</p>
          <div className="flex items-center gap-5">
            <Link href="/about" className="min-h-[44px] inline-flex items-center hover:text-white transition-colors duration-fast">
              Philosophy
            </Link>
            <Link href="/contact" className="min-h-[44px] inline-flex items-center hover:text-white transition-colors duration-fast">
              Contact
            </Link>
            <Link href="/login" className="min-h-[44px] inline-flex items-center text-stone-300 hover:text-white transition-colors duration-fast">
              Login
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
