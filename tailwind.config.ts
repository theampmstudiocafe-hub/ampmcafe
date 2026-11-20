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
            DEFAULT: "var(--color-accent)",
            hover: "var(--color-accent-hover)",
            light: "var(--color-accent-soft)",
          },
          sage: {
            DEFAULT: "var(--color-sage)",
            hover: "var(--color-sage-hover)",
            light: "var(--color-sage-soft)",
          },
          linen: {
            DEFAULT: "var(--color-bg)",
            dark: "var(--color-surface-muted)",
            border: "var(--color-border)",
          },
          slate: {
            DEFAULT: "var(--color-ink)",
            light: "var(--color-ink-muted)",
            dark: "var(--color-dark-surface)",
          },
          clay: {
            DEFAULT: "var(--color-clay)",
            light: "var(--color-clay-soft)",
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
