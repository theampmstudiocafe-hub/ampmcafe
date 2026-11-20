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
        background: "var(--color-bg)",
        foreground: "var(--color-ink)",
        studio: {
          terracotta: {
            DEFAULT: "rgb(var(--color-accent-rgb) / <alpha-value>)",
            hover: "rgb(var(--color-accent-hover-rgb) / <alpha-value>)",
            light: "rgb(var(--color-accent-soft-rgb) / <alpha-value>)",
          },
          sage: {
            DEFAULT: "rgb(var(--color-sage-rgb) / <alpha-value>)",
            hover: "rgb(var(--color-sage-hover-rgb) / <alpha-value>)",
            light: "rgb(var(--color-sage-soft-rgb) / <alpha-value>)",
          },
          linen: {
            DEFAULT: "rgb(var(--color-bg-rgb) / <alpha-value>)",
            dark: "rgb(var(--color-surface-muted-rgb) / <alpha-value>)",
            border: "rgb(var(--color-border-rgb) / <alpha-value>)",
          },
          slate: {
            DEFAULT: "rgb(var(--color-ink-rgb) / <alpha-value>)",
            light: "rgb(var(--color-ink-muted-rgb) / <alpha-value>)",
            dark: "rgb(var(--color-dark-surface-rgb) / <alpha-value>)",
          },
          clay: {
            DEFAULT: "rgb(var(--color-clay-rgb) / <alpha-value>)",
            light: "rgb(var(--color-clay-soft-rgb) / <alpha-value>)",
          },
        },
      },
      fontFamily: {
        sans: ["var(--font-sans)", "system-ui", "-apple-system", "sans-serif"],
        serif: ["var(--font-serif)", "Georgia", "serif"],
      },
      borderRadius: {
        "studio-sm": "var(--radius-sm)",
        "studio-md": "var(--radius-md)",
        "studio-lg": "var(--radius-lg)",
        "studio-xl": "var(--radius-xl)",
      },
      boxShadow: {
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
