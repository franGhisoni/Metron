/** Metron mark: two arcs that meet, in the app's two accents. */
export const Logo = ({ size = "md" }: { size?: "md" | "lg" }) => (
  <span className={(size === "lg" ? "h-12 w-12 rounded-2xl" : "h-8 w-8 rounded-xl") + " flex items-center justify-center bg-slate-950 shadow-[inset_2px_2px_5px_rgba(0,0,0,0.6),inset_-2px_-2px_5px_rgba(255,255,255,0.03)]"}>
    <svg viewBox="0 0 24 24" className={size === "lg" ? "h-7 w-7" : "h-5 w-5"} fill="none" aria-hidden>
      <defs>
        <linearGradient id="metron-mark" x1="0" y1="0" x2="24" y2="24" gradientUnits="userSpaceOnUse">
          <stop stopColor="#6ee5c6" />
          <stop offset="1" stopColor="#9b8cff" />
        </linearGradient>
      </defs>
      <path
        d="M4 18V7.5a2.5 2.5 0 0 1 4.6-1.4L12 11l3.4-4.9A2.5 2.5 0 0 1 20 7.5V18"
        stroke="url(#metron-mark)"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  </span>
);
