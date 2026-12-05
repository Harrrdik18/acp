import type { ReactNode } from "react";
import { Icon, type IconName } from "./Icon";

const AVATAR_COLORS = [
  "bg-rose-100 text-rose-700",
  "bg-amber-100 text-amber-800",
  "bg-emerald-100 text-emerald-700",
  "bg-sky-100 text-sky-700",
  "bg-violet-100 text-violet-700",
  "bg-fuchsia-100 text-fuchsia-700",
  "bg-lime-100 text-lime-800",
  "bg-orange-100 text-orange-700",
];

export function Avatar({ name, size = "md", trainer = false }: { name: string; size?: "sm" | "md" | "lg"; trainer?: boolean }) {
  const clean = name.replace(/\(.*?\)/g, "").trim();
  const initials = clean
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
  const hash = [...clean].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  const color = trainer ? "bg-brand-700 text-white" : AVATAR_COLORS[hash % AVATAR_COLORS.length];
  const dims = { sm: "h-6 w-6 text-[10px]", md: "h-8 w-8 text-xs", lg: "h-11 w-11 text-sm" }[size];
  return <span className={`inline-flex shrink-0 items-center justify-center rounded-full font-semibold ${dims} ${color}`}>{initials}</span>;
}

export function StatusBadge({ status }: { status: "OPEN" | "RESOLVED" }) {
  return status === "RESOLVED" ? (
    <span className="chip bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200">
      <Icon name="check" className="h-3 w-3" /> Resolved
    </span>
  ) : (
    <span className="chip bg-amber-50 text-amber-700 ring-1 ring-amber-200">
      <span className="h-1.5 w-1.5 rounded-full bg-amber-500" /> Open
    </span>
  );
}

export function TimePill({ children }: { children: ReactNode }) {
  return (
    <span className="chip bg-brand-50 font-mono text-brand-800 ring-1 ring-brand-100">
      <Icon name="clock" className="h-3 w-3" />
      {children}
    </span>
  );
}

export function PageHeader({ title, subtitle, action }: { title: string; subtitle?: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-slate-900">{title}</h1>
        {subtitle && <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function EmptyState({ icon = "inbox", title, children }: { icon?: IconName; title: string; children?: ReactNode }) {
  return (
    <div className="card flex flex-col items-center py-10 text-center">
      <span className="mb-3 rounded-full bg-slate-100 p-3 text-slate-400">
        <Icon name={icon} className="h-6 w-6" />
      </span>
      <p className="font-semibold text-slate-700">{title}</p>
      {children && <div className="mt-1 max-w-sm text-sm text-slate-500">{children}</div>}
    </div>
  );
}

export function Skeleton({ lines = 3 }: { lines?: number }) {
  return (
    <div className="space-y-2">
      {Array.from({ length: lines }, (_, i) => (
        <div key={i} className="card space-y-2">
          <div className="skeleton h-3 w-1/3" />
          <div className="skeleton h-4 w-3/4" />
          <div className="skeleton h-3 w-1/2" />
        </div>
      ))}
    </div>
  );
}

export function ProgressBar({ value, className = "" }: { value: number; className?: string }) {
  return (
    <div className={`h-2 overflow-hidden rounded-full bg-slate-100 ${className}`}>
      <div className="h-full rounded-full bg-gradient-to-r from-brand-500 to-brand-700 transition-all" style={{ width: `${Math.round(value * 100)}%` }} />
    </div>
  );
}

export function Stat({ label, value, icon, tone = "slate" }: { label: string; value: ReactNode; icon: IconName; tone?: "slate" | "amber" | "emerald" | "orange" }) {
  const tones = {
    slate: "bg-slate-100 text-slate-600",
    amber: "bg-amber-100 text-amber-700",
    emerald: "bg-emerald-100 text-emerald-700",
    orange: "bg-orange-100 text-orange-700",
  }[tone];
  return (
    <div className="card flex items-center gap-3 !p-3">
      <span className={`rounded-xl p-2 ${tones}`}>
        <Icon name={icon} className="h-5 w-5" />
      </span>
      <div>
        <div className="text-xl font-bold leading-none">{value}</div>
        <div className="mt-1 text-xs text-slate-500">{label}</div>
      </div>
    </div>
  );
}
