import { fmtTime, type Hotspots } from "../api/client";
import { Icon } from "./Icon";

/**
 * Part B: confusion hotspots. Doubt markers along the video timeline, with
 * a heat band where several peers got stuck. Tap a band to jump there.
 */
export function Timeline({
  data,
  current,
  onSeek,
  compact = false,
}: {
  data: Hotspots;
  current?: number;
  onSeek?: (sec: number, doubtIds: string[]) => void;
  compact?: boolean;
}) {
  const pct = (s: number) => `${(s / Math.max(1, data.durationSec)) * 100}%`;
  const hot = data.buckets.filter((b) => b.hot);
  return (
    <div>
      <div className={`relative overflow-hidden rounded-lg bg-slate-100 ${compact ? "h-5" : "h-9"}`} aria-label="Doubt timeline">
        {data.buckets.map((b) => (
          <button
            key={b.startSec}
            title={`${fmtTime(b.startSec)}–${fmtTime(b.endSec)}: ${b.count} doubt(s), ${b.open} open`}
            onClick={() => onSeek?.(b.startSec, b.doubtIds)}
            className="absolute top-0 h-full transition hover:brightness-95"
            style={{
              left: pct(b.startSec),
              width: `max(6px, ${pct(b.endSec - b.startSec)})`,
              background: b.hot ? `rgba(234, 88, 12, ${0.35 + b.intensity * 0.5})` : `rgba(245, 158, 11, ${0.25 + b.intensity * 0.3})`,
            }}
          />
        ))}
        {data.markers.map((m) => (
          <span
            key={m.id}
            className={`pointer-events-none absolute top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-white ${
              m.status === "OPEN" ? "bg-amber-600" : "bg-emerald-600"
            }`}
            style={{ left: pct(m.timestampSec) }}
          />
        ))}
        {current !== undefined && (
          <span className="pointer-events-none absolute top-0 h-full w-0.5 bg-brand-700 shadow-[0_0_0_2px_rgba(255,255,255,0.7)]" style={{ left: pct(current) }} />
        )}
      </div>
      <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-slate-500">
        <span className="tabular-nums">00:00</span>
        <span className="flex items-center gap-1 truncate">
          {hot.length > 0 ? (
            <>
              <Icon name="flame" className="h-3 w-3 text-orange-600" />
              <span>
                <span className="font-medium text-orange-700">Peers got stuck around {hot.map((h) => fmtTime(h.startSec)).join(", ")}</span> · {data.markers.length}{" "}
                doubt(s)
              </span>
            </>
          ) : (
            <span>{data.markers.length ? `${data.markers.length} doubt(s)` : "No doubts yet"}</span>
          )}
        </span>
        <span className="tabular-nums">{fmtTime(data.durationSec)}</span>
      </div>
    </div>
  );
}
