import type { Config } from "tailwindcss";

// Soft-dark neumorphic theme. `slate` is redefined as a cool graphite scale so
// every existing slate-* class picks up the new surfaces and text tones.
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        slate: {
          50: "#f6f7fa",
          100: "#edf0f5",
          200: "#dbe0e9",
          300: "#c0c8d6",
          400: "#9aa4b7",
          500: "#6f7a8f",
          600: "#4a5366",
          700: "#2b3241",
          800: "#1f2531",
          900: "#171b24",
          950: "#0f1218",
        },
        brand: {
          50: "#ecfdf8",
          100: "#d0faee",
          200: "#a3f2dc",
          300: "#6ee5c6",
          400: "#3dd3b0",
          500: "#1fb99a",
          600: "#16967f",
          700: "#147867",
          800: "#145f53",
          900: "#134e45",
          950: "#062e29",
        },
        iris: {
          300: "#b8b0ff",
          400: "#9b8cff",
          500: "#7c6cf6",
          600: "#6550e0",
        },
      },
      fontFamily: {
        sans: ["'Manrope Variable'", "ui-sans-serif", "system-ui", "sans-serif"],
        display: ["'Sora Variable'", "'Manrope Variable'", "ui-sans-serif", "sans-serif"],
      },
      borderRadius: {
        xl: "1rem",
        "2xl": "1.375rem",
      },
      keyframes: {
        shimmer: { "100%": { transform: "translateX(100%)" } },
        aurora: {
          "0%, 100%": { transform: "translate3d(0,0,0) scale(1)" },
          "50%": { transform: "translate3d(4%, -3%, 0) scale(1.08)" },
        },
      },
      animation: {
        shimmer: "shimmer 1.6s infinite",
        aurora: "aurora 28s ease-in-out infinite",
      },
    },
  },
  plugins: [],
} satisfies Config;
