import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/features/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        /* Semantic Brand Tokens */
        primary: {
          DEFAULT: "rgb(var(--color-primary-rgb) / <alpha-value>)",
          hover: "rgb(var(--color-primary-hover-rgb) / <alpha-value>)",
          soft: "rgb(var(--color-primary-soft-rgb) / <alpha-value>)",
          foreground: "var(--color-primary-foreground)",
        },
        secondary: {
          DEFAULT: "rgb(var(--color-secondary-rgb) / <alpha-value>)",
          hover: "rgb(var(--color-secondary-hover-rgb) / <alpha-value>)",
          soft: "rgb(var(--color-secondary-soft-rgb) / <alpha-value>)",
          foreground: "var(--color-secondary-foreground)",
        },
        accent: {
          DEFAULT: "rgb(var(--color-accent-rgb) / <alpha-value>)",
          hover: "rgb(var(--color-accent-hover-rgb) / <alpha-value>)",
          soft: "rgb(var(--color-accent-soft-rgb) / <alpha-value>)",
        },
        background: "rgb(var(--color-background-rgb) / <alpha-value>)",
        foreground: "rgb(var(--color-text-rgb) / <alpha-value>)",
        surface: {
          DEFAULT: "rgb(var(--color-surface-rgb) / <alpha-value>)",
          muted: "rgb(var(--color-surface-muted-rgb) / <alpha-value>)",
          dark: "rgb(var(--color-surface-dark-rgb) / <alpha-value>)",
        },
        text: "rgb(var(--color-text-rgb) / <alpha-value>)",
        muted: {
          DEFAULT: "rgb(var(--color-muted-rgb) / <alpha-value>)",
          surface: "rgb(var(--color-surface-muted-rgb) / <alpha-value>)",
        },
        border: {
          DEFAULT: "rgb(var(--color-border-rgb) / <alpha-value>)",
          subtle: "rgb(var(--color-border-subtle-rgb) / <alpha-value>)",
        },
        success: {
          DEFAULT: "rgb(var(--color-success-rgb) / <alpha-value>)",
          hover: "rgb(var(--color-success-hover-rgb) / <alpha-value>)",
          soft: "rgb(var(--color-success-soft-rgb) / <alpha-value>)",
        },
        error: {
          DEFAULT: "rgb(var(--color-error-rgb) / <alpha-value>)",
          hover: "rgb(var(--color-error-hover-rgb) / <alpha-value>)",
          soft: "rgb(var(--color-error-soft-rgb) / <alpha-value>)",
        },

        /* Legacy Studio Token Aliases (mapped to brand CSS variables) */
        studio: {
          terracotta: {
            DEFAULT: "rgb(var(--color-primary-rgb) / <alpha-value>)",
            hover: "rgb(var(--color-primary-hover-rgb) / <alpha-value>)",
            light: "rgb(var(--color-primary-soft-rgb) / <alpha-value>)",
          },
          sage: {
            DEFAULT: "rgb(var(--color-success-rgb) / <alpha-value>)",
            hover: "rgb(var(--color-success-hover-rgb) / <alpha-value>)",
            light: "rgb(var(--color-success-soft-rgb) / <alpha-value>)",
          },
          linen: {
            DEFAULT: "rgb(var(--color-background-rgb) / <alpha-value>)",
            dark: "rgb(var(--color-surface-muted-rgb) / <alpha-value>)",
            border: "rgb(var(--color-border-subtle-rgb) / <alpha-value>)",
          },
          slate: {
            DEFAULT: "rgb(var(--color-text-rgb) / <alpha-value>)",
            light: "rgb(var(--color-muted-rgb) / <alpha-value>)",
            dark: "rgb(var(--color-surface-dark-rgb) / <alpha-value>)",
          },
          clay: {
            DEFAULT: "rgb(var(--color-accent-rgb) / <alpha-value>)",
            light: "rgb(var(--color-accent-soft-rgb) / <alpha-value>)",
          },
        },
      },
      fontFamily: {
        sans: ["var(--font-sans)", "system-ui", "-apple-system", "sans-serif"],
        serif: ["var(--font-serif)", "Georgia", "serif"],
        heading: ["var(--font-serif)", "Georgia", "serif"],
        body: ["var(--font-sans)", "system-ui", "-apple-system", "sans-serif"],
      },
      fontSize: {
        display: ["var(--text-display)", { lineHeight: "1.08", letterSpacing: "-0.02em" }],
        h1: ["var(--text-h1)", { lineHeight: "1.12", letterSpacing: "-0.015em" }],
        h2: ["var(--text-h2)", { lineHeight: "1.18", letterSpacing: "-0.01em" }],
        h3: ["var(--text-h3)", { lineHeight: "1.25", letterSpacing: "-0.005em" }],
        h4: ["var(--text-h4)", { lineHeight: "1.35" }],
        "body-lg": ["var(--text-body-lg)", { lineHeight: "1.65" }],
        body: ["var(--text-body)", { lineHeight: "1.6" }],
        "body-sm": ["var(--text-body-sm)", { lineHeight: "1.5" }],
        caption: ["var(--text-caption)", { lineHeight: "1.4", letterSpacing: "0.04em" }],
        overline: ["var(--text-overline)", { lineHeight: "1.2", letterSpacing: "0.16em" }],
      },
      spacing: {
        "brand-1": "var(--space-1)",
        "brand-2": "var(--space-2)",
        "brand-3": "var(--space-3)",
        "brand-4": "var(--space-4)",
        "brand-5": "var(--space-5)",
        "brand-6": "var(--space-6)",
        "brand-8": "var(--space-8)",
        "brand-10": "var(--space-10)",
        "brand-12": "var(--space-12)",
        "brand-16": "var(--space-16)",
        "brand-20": "var(--space-20)",
      },
      borderRadius: {
        "brand-xs": "var(--radius-xs)",
        "brand-sm": "var(--radius-sm)",
        "brand-md": "var(--radius-md)",
        "brand-lg": "var(--radius-lg)",
        "brand-xl": "var(--radius-xl)",
        "brand-pill": "var(--radius-pill)",
        "studio-sm": "var(--radius-sm)",
        "studio-md": "var(--radius-md)",
        "studio-lg": "var(--radius-lg)",
        "studio-xl": "var(--radius-xl)",
      },
      boxShadow: {
        "brand-xs": "var(--shadow-xs)",
        "brand-sm": "var(--shadow-sm)",
        "brand-md": "var(--shadow-md)",
        "brand-lg": "var(--shadow-lg)",
        "studio-xs": "var(--shadow-xs)",
        "studio-sm": "var(--shadow-sm)",
        "studio-md": "var(--shadow-md)",
        "studio-lg": "var(--shadow-lg)",
      },
      zIndex: {
        sticky: "var(--z-sticky)",
        header: "var(--z-header)",
        backdrop: "var(--z-backdrop)",
        drawer: "var(--z-drawer)",
        modal: "var(--z-modal)",
        toast: "var(--z-toast)",
      },
      transitionDuration: {
        fast: "var(--duration-fast)",
        normal: "var(--duration-normal)",
        slow: "var(--duration-slow)",
      },
      transitionTimingFunction: {
        "studio-out": "var(--ease-out)",
      },
    },
  },
  plugins: [],
};
export default config;
