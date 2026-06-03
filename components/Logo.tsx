import Link from "next/link";

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <Link href="/dashboard" className="flex items-center gap-3">
      <span className="grid h-10 w-10 place-items-center rounded-lg bg-slate-950 ring-1 ring-white/10">
        <svg viewBox="0 0 48 48" aria-hidden="true" className="h-7 w-7">
          <defs>
            <linearGradient id="flowtrack-mark" x1="6" y1="9" x2="42" y2="39">
              <stop stopColor="#6366f1" />
              <stop offset="1" stopColor="#a855f7" />
            </linearGradient>
          </defs>
          <path d="M8 10l20 14L8 38V10z" fill="url(#flowtrack-mark)" opacity=".92" />
          <path
            d="M20 31.5l7.2 7.2L43 16.2"
            fill="none"
            stroke="url(#flowtrack-mark)"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="6"
          />
        </svg>
      </span>
      {!compact && <span className="text-lg font-semibold tracking-normal text-white">FlowTrack</span>}
    </Link>
  );
}
