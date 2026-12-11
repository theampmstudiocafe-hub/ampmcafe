"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { MenuSkeleton } from "@/components/ui/Skeleton";
import {
  UtensilsCrossed,
  Coffee,
  Sparkles,
  Leaf,
  Wheat,
  ShieldCheck,
  Search,
  Filter,
  ArrowRight,
  QrCode,
  Flame,
  HeartHandshake,
  CheckCircle2,
} from "lucide-react";

interface MenuItem {
  id: string;
  name: string;
  description: string;
  price_inr: number;
  dietary_tags: string[];
  image_url: string;
  is_available: boolean;
}

interface MenuCategory {
  id: string;
  name: string;
  slug: string;
  kitchen_station: string;
  items: MenuItem[];
}

export default function MenuPage() {
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [selectedTag, setSelectedTag] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");

  useEffect(() => {
    async function fetchMenu() {
      try {
        const res = await fetch("/api/menu");
        const json = await res.json();
        if (json.categories) {
          setCategories(json.categories);
        }
      } catch (err) {
        console.error("Failed to load menu", err);
      } finally {
        setLoading(false);
      }
    }
    fetchMenu();
  }, []);

  const dietaryTagsList = [
    { label: "All Diets", value: "all" },
    { label: "🌱 Vegan", value: "vegan" },
    { label: "🌾 Gluten-Free", value: "gluten_free" },
    { label: "🌿 Organic", value: "organic" },
    { label: "🍯 Sugar-Free", value: "sugar_free" },
    { label: "⚡ High Protein", value: "high_protein" },
  ];

  // Flatten and filter items
  const allItems: (MenuItem & { categoryName: string; categorySlug: string })[] = [];
  categories.forEach((cat) => {
    cat.items.forEach((item) => {
      allItems.push({
        ...item,
        categoryName: cat.name,
        categorySlug: cat.slug,
      });
    });
  });

  const filteredItems = allItems.filter((item) => {
    const matchesCategory =
      selectedCategory === "all" || item.categorySlug === selectedCategory;
    const matchesTag =
      selectedTag === "all" ||
      (item.dietary_tags && item.dietary_tags.includes(selectedTag));
    const matchesSearch =
      item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (item.description &&
        item.description.toLowerCase().includes(searchQuery.toLowerCase()));
    return matchesCategory && matchesTag && matchesSearch;
  });

  return (
    <div className="min-h-dvh bg-background text-text">
      {/* Header Banner (next/image priority for <2.5s LCP) */}
      <section className="relative pt-14 pb-14 sm:pt-20 sm:pb-16 px-4 sm:px-6 bg-surface-dark text-background overflow-hidden">
        <div className="absolute inset-0" aria-hidden="true">
          <Image
            src="https://images.unsplash.com/photo-1540420773420-3366772f4999?q=65&w=800&auto=format&fit=crop"
            alt=""
            fill
            quality={50}
            sizes="(max-width: 768px) 640px, 1200px"
            className="object-cover opacity-20"
          />
        </div>
        <div className="relative max-w-5xl mx-auto text-center space-y-5">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-brand-pill bg-accent/20 text-accent text-xs font-semibold uppercase tracking-widest border border-accent/35">
            <Sparkles className="w-3.5 h-3.5" />
            THE AM:PM STUDIO • Nourish Café
          </div>
          <h1 className="text-fluid-display font-heading font-bold text-surface">
            Conscious Cuisine for <br className="hidden sm:inline" />
            <span className="italic font-medium text-accent">All-Day Vitality</span>
          </h1>
          <p className="max-w-2xl mx-auto text-secondary-soft/90 text-sm sm:text-base leading-relaxed">
            Designed to complement your yoga practice. Wholesome organic ingredients,
            botanical adaptogens, zero refined sugars, and cold-pressed oils.
          </p>

          <div className="pt-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs tracking-wider uppercase text-secondary-soft">
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-accent" /> 100% Plant-Forward
            </span>
            <span className="hidden sm:inline text-secondary">•</span>
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-accent" /> Sahyadri Farm Sourced
            </span>
            <span className="hidden sm:inline text-secondary">•</span>
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-accent" /> Ayurvedic Balance
            </span>
          </div>
        </div>
      </section>

      {/* Filter and Search Bar */}
      <section className="sticky top-16 lg:top-20 z-sticky bg-background/95 backdrop-blur-md border-b border-border-subtle shadow-brand-xs py-3.5 px-4 sm:px-6">
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row md:items-center justify-between gap-3">
          {/* Category Tabs */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 md:pb-0 no-scrollbar">
            <button
              type="button"
              onClick={() => setSelectedCategory("all")}
              className={`min-h-[44px] px-4 py-2 rounded-brand-pill text-xs font-semibold uppercase tracking-wider transition-colors duration-fast whitespace-nowrap ${
                selectedCategory === "all"
                  ? "bg-surface-dark text-surface shadow-brand-xs"
                  : "bg-surface text-text border border-border-subtle hover:border-primary"
              }`}
            >
              All Offerings
            </button>
            {categories.map((cat) => (
              <button
                type="button"
                key={cat.id}
                onClick={() => setSelectedCategory(cat.slug)}
                className={`min-h-[44px] px-4 py-2 rounded-brand-pill text-xs font-semibold uppercase tracking-wider transition-colors duration-fast whitespace-nowrap ${
                  selectedCategory === cat.slug
                    ? "bg-surface-dark text-surface shadow-brand-xs"
                    : "bg-surface text-text border border-border-subtle hover:border-primary"
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>

          {/* Search Box (16px on mobile, 44px height) */}
          <div className="relative w-full md:w-72">
            <Search className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              aria-label="Search dishes or ingredients"
              placeholder="Search dishes or ingredients..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full min-h-[44px] pl-10 pr-4 py-2 text-base sm:text-sm bg-surface text-text border border-border rounded-brand-pill focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-colors duration-fast placeholder:text-muted/75"
            />
          </div>
        </div>

        {/* Dietary Filters */}
        <div className="max-w-6xl mx-auto mt-2.5 pt-2.5 border-t border-border-subtle/80 flex items-center gap-2 overflow-x-auto no-scrollbar">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted flex items-center gap-1 mr-1 whitespace-nowrap">
            <Filter className="w-3.5 h-3.5" /> Diet:
          </span>
          {dietaryTagsList.map((tag) => (
            <button
              type="button"
              key={tag.value}
              onClick={() => setSelectedTag(tag.value)}
              className={`min-h-[44px] px-3.5 py-2 rounded-brand-pill text-xs font-medium transition-colors duration-fast whitespace-nowrap ${
                selectedTag === tag.value
                  ? "bg-primary-soft text-primary font-semibold border border-primary/40"
                  : "bg-surface text-text border border-border-subtle hover:border-primary/50"
              }`}
            >
              {tag.label}
            </button>
          ))}
        </div>
      </section>

      {/* Menu Grid */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 py-10">
        {loading ? (
          <MenuSkeleton />
        ) : filteredItems.length === 0 ? (
          <div className="text-center py-16 bg-surface rounded-brand-xl border border-dashed border-border p-8">
            <UtensilsCrossed className="w-10 h-10 text-muted mx-auto mb-3" />
            <h2 className="text-lg font-heading font-semibold text-text">No dishes found</h2>
            <p className="text-sm text-muted mt-1 max-w-sm mx-auto">
              Try adjusting your dietary filter or search query to see other nourishing
              options.
            </p>
            <button
              type="button"
              onClick={() => {
                setSelectedCategory("all");
                setSelectedTag("all");
                setSearchQuery("");
              }}
              className="mt-4 min-h-[44px] px-5 py-2.5 bg-primary hover:bg-primary-hover text-primary-foreground rounded-brand-pill text-xs uppercase tracking-wider font-semibold transition-colors duration-fast"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredItems.map((item) => (
              <div
                key={item.id}
                className="group bg-surface rounded-brand-xl overflow-hidden border border-border-subtle shadow-brand-xs hover:shadow-brand-md hover:border-primary/50 transition-all duration-normal flex flex-col justify-between"
              >
                <div>
                  {/* Item Image via next/image */}
                  <div className="relative h-52 w-full overflow-hidden bg-surface-muted">
                    <Image
                      src={
                        item.image_url ||
                        "https://images.unsplash.com/photo-1540420773420-3366772f4999?q=80&w=800&auto=format&fit=crop"
                      }
                      alt={item.name}
                      fill
                      sizes="(max-width: 768px) 100vw, (max-width: 1024px) 50vw, 33vw"
                      className="object-cover group-hover:scale-105 transition-transform duration-slow ease-studio-out"
                    />
                    <div className="absolute top-3 left-3 flex flex-wrap gap-1">
                      <span className="px-2.5 py-1 rounded-brand-pill bg-surface-dark/85 backdrop-blur-sm text-[10px] font-semibold tracking-wider uppercase text-background">
                        {item.categoryName}
                      </span>
                    </div>
                  </div>

                  {/* Item Info */}
                  <div className="p-6">
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <h3 className="text-lg font-heading font-bold text-text group-hover:text-primary transition-colors duration-fast">
                        {item.name}
                      </h3>
                      <span className="text-base font-semibold text-text whitespace-nowrap">
                        ₹{item.price_inr}
                      </span>
                    </div>

                    <p className="text-xs text-muted leading-relaxed mb-4">
                      {item.description}
                    </p>

                    {/* Dietary Tags */}
                    {item.dietary_tags && item.dietary_tags.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mb-4">
                        {item.dietary_tags.map((tag) => (
                          <span
                            key={tag}
                            className="px-2 py-0.5 rounded-brand-xs text-[10px] font-medium tracking-wide uppercase bg-surface-muted/70 text-muted border border-border-subtle"
                          >
                            {tag.replace("_", " ")}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Card Footer / In-House Ordering Preview */}
                <div className="px-6 py-4 border-t border-border-subtle/80 flex items-center justify-between text-xs text-muted">
                  <span className="flex items-center gap-1.5 text-muted">
                    <QrCode className="w-3.5 h-3.5 text-primary" />
                    Scan QR at Table
                  </span>
                  <span className="text-[11px] text-success font-semibold bg-success-soft px-2.5 py-0.5 rounded-brand-pill">
                    Fresh in Kitchen
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Philosophy Callout */}
      <section className="bg-surface-muted/60 border-y border-border-subtle py-16 px-4 sm:px-6">
        <div className="max-w-5xl mx-auto">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <span className="text-overline text-primary">
              Our Sourcing Standard
            </span>
            <h2 className="text-fluid-h2 font-heading font-bold text-text mt-2">
              AM Nourishment to PM Restoration
            </h2>
            <p className="text-sm text-muted mt-3">
              We never compromise with commercial shortcuts. Food at THE AM:PM STUDIO is
              medicine for your cells.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-surface p-6 rounded-brand-xl border border-border-subtle shadow-brand-sm">
              <div className="w-10 h-10 rounded-full bg-success-soft flex items-center justify-center text-success mb-4">
                <Leaf className="w-5 h-5" />
              </div>
              <h4 className="font-heading font-bold text-text text-lg mb-2">
                Local Organic Soil
              </h4>
              <p className="text-xs text-muted leading-relaxed">
                Herbs and greens arrive daily from certified regenerative farms in
                Mulshi and the Sahyadri foothills, free of chemical pesticides.
              </p>
            </div>

            <div className="bg-surface p-6 rounded-brand-xl border border-border-subtle shadow-brand-sm">
              <div className="w-10 h-10 rounded-full bg-accent-soft flex items-center justify-center text-primary mb-4">
                <Flame className="w-5 h-5" />
              </div>
              <h4 className="font-heading font-bold text-text text-lg mb-2">
                Cold-Pressed Oils Only
              </h4>
              <p className="text-xs text-muted leading-relaxed">
                We strictly ban industrial seed oils and palm oil. Every dish is
                prepared with wooden cold-pressed sesame, virgin coconut, or A2 bilona
                ghee.
              </p>
            </div>

            <div className="bg-surface p-6 rounded-brand-xl border border-border-subtle shadow-brand-sm">
              <div className="w-10 h-10 rounded-full bg-primary-soft flex items-center justify-center text-primary mb-4">
                <Wheat className="w-5 h-5" />
              </div>
              <h4 className="font-heading font-bold text-text text-lg mb-2">
                Zero Refined Sugar
              </h4>
              <p className="text-xs text-muted leading-relaxed">
                All elixirs and desserts derive sweetness from whole Medjool dates,
                wild unpasteurized forest honey, or stone-ground Khandsari.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Synergistic Yoga & Café CTA */}
      <section className="py-16 sm:py-20 px-4 sm:px-6 max-w-5xl mx-auto">
        <div className="bg-surface-dark text-background rounded-brand-xl p-8 md:p-14 relative overflow-hidden flex flex-col md:flex-row items-center justify-between gap-8 shadow-brand-lg">
          <div className="space-y-4 max-w-xl">
            <span className="text-overline text-accent">
              Practice &amp; Nourish
            </span>
            <h2 className="text-fluid-h2 font-heading font-bold text-surface">
              Join Us on the Mat, Stay for Brunch
            </h2>
            <p className="text-sm text-secondary-soft/85 leading-relaxed">
              Experience the harmony of our Koregaon Park shala. Practice your morning
              Vinyasa or Sound Bath, followed by a ceremonial matcha on the garden
              veranda.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 w-full md:w-auto shrink-0">
            <Link
              href="/book"
              className="min-h-[44px] px-7 py-3 bg-accent hover:bg-accent-hover text-text font-bold rounded-brand-pill text-xs uppercase tracking-widest transition-colors duration-fast text-center shadow-brand-md flex items-center justify-center gap-2 whitespace-nowrap"
            >
              Book Class Now <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/contact"
              className="min-h-[44px] px-6 py-3 border border-surface/25 hover:border-surface/50 text-background font-semibold rounded-brand-pill text-xs uppercase tracking-widest transition-colors duration-fast text-center hover:bg-surface/10 flex items-center justify-center whitespace-nowrap"
            >
              Visit Shala
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
