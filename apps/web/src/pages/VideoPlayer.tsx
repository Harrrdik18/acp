import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api, ApiError, fmtTime, type DoubtSummary, type Hotspots, type Me } from "../api/client";
import { Timeline } from "../components/Timeline";
import { DoubtCard } from "../components/DoubtCard";
import { EmptyState, StatusBadge } from "../components/ui";
import { Icon } from "../components/Icon";

type Video = {
  id: string;
  title: string;
  url: string;
  order: number;
  durationSec: number;
  courseId: string;
  course: { title: string };
  completed: boolean;
  lastPositionSec: number;
};

export function VideoPlayer({ me }: { me: Me }) {
  const { id = "" } = useParams();
  const ref = useRef<HTMLVideoElement>(null);
  const [now, setNow] = useState(0);
  const [asking, setAsking] = useState(false);
  const [focus, setFocus] = useState<{ ids: string[]; at: number } | null>(null);
  const qc = useQueryClient();

  const video = useQuery({ queryKey: ["video", id], queryFn: () => api<Video>(`/videos/${id}`) });
  const hotspots = useQuery({ queryKey: ["hotspots", id], queryFn: () => api<Hotspots>(`/videos/${id}/hotspots`) });
  const doubts = useQuery({ queryKey: ["doubts", `videoId=${id}`], queryFn: () => api<DoubtSummary[]>(`/doubts?videoId=${id}`) });

  const complete = useMutation({
    mutationFn: () => api(`/videos/${id}/complete`, { method: "POST" }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["video", id] });
      qc.invalidateQueries({ queryKey: ["courses"] });
      qc.invalidateQueries({ queryKey: ["doubts"] });
    },
  });

  // Resume where the student left off; save position occasionally.
  useEffect(() => {
    const v = ref.current;
    if (v && video.data?.lastPositionSec && !video.data.completed) v.currentTime = video.data.lastPositionSec;
  }, [video.data?.id]);
  useEffect(() => {
    if (me.role !== "STUDENT") return;
    const t = setInterval(() => {
      const v = ref.current;
      if (v && !v.paused) api(`/videos/${id}/position`, { method: "POST", body: { positionSec: v.currentTime } }).catch(() => {});
    }, 15_000);
    return () => clearInterval(t);
  }, [id, me.role]);

  if (video.error instanceof ApiError && video.error.status === 404)
    return (
      <EmptyState icon="lock" title="This video isn't unlocked yet">
        Finish the previous lesson to unlock it.{" "}
        <Link to="/" className="font-medium text-brand-700 underline">
          Back to courses
        </Link>
      </EmptyState>
    );
  if (!video.data)
    return (
      <div className="space-y-3">
        <div className="skeleton h-5 w-1/2" />
        <div className="skeleton aspect-video w-full !rounded-2xl" />
      </div>
    );
  const v = video.data;

  const seek = (sec: number, ids?: string[]) => {
    if (ref.current) ref.current.currentTime = sec;
    setNow(sec);
    if (ids) setFocus({ ids, at: sec });
  };
  const all = doubts.data ?? [];
  const shown = focus ? all.filter((d) => focus.ids.includes(d.id)) : all;

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="space-y-4">
        <div>
          <Link to="/" className="mb-1 inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-brand-700">
            <Icon name="back" className="h-3.5 w-3.5" /> {v.course.title} · Video {v.order}
          </Link>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="text-xl font-bold tracking-tight">{v.title}</h1>
            {v.completed && (
              <span className="chip bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200">
                <Icon name="check" className="h-3 w-3" /> Completed
              </span>
            )}
          </div>
        </div>

        <div className="overflow-hidden rounded-2xl bg-black shadow-lg ring-1 ring-slate-900/10">
          <video
            ref={ref}
            src={v.url}
            controls
            playsInline
            preload="metadata"
            className="aspect-video w-full"
            onTimeUpdate={(e) => setNow(e.currentTarget.currentTime)}
            onEnded={() => me.role === "STUDENT" && !v.completed && complete.mutate()}
          />
        </div>

        {hotspots.data && (
          <div className="card !p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="label">Doubts on the timeline</span>
              <span className="flex items-center gap-3 text-[11px] text-slate-500">
                <span className="flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-amber-600" /> open
                </span>
                <span className="flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-emerald-600" /> resolved
                </span>
              </span>
            </div>
            <Timeline data={hotspots.data} current={now} onSeek={seek} />
          </div>
        )}

        {me.role === "STUDENT" && (
          <div className="flex flex-wrap gap-2">
            <button
              className="btn-primary"
              onClick={() => {
                ref.current?.pause();
                setAsking(true);
              }}
            >
              ✋ Ask a doubt at {fmtTime(now)}
            </button>
            {!v.completed && (
              <button className="btn-ghost" onClick={() => complete.mutate()} disabled={complete.isPending}>
                <Icon name="check" /> Mark as complete
              </button>
            )}
          </div>
        )}

        {asking && <AskDoubt videoId={v.id} durationSec={v.durationSec} at={now} onClose={() => setAsking(false)} />}
      </div>

      <aside className="space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">
            Doubts on this video <span className="font-normal text-slate-400">({all.length})</span>
          </h2>
          {focus && (
            <button className="text-xs font-medium text-brand-700 hover:underline" onClick={() => setFocus(null)}>
              Show all
            </button>
          )}
        </div>
        {focus && (
          <p className="rounded-lg bg-orange-50 px-2 py-1 text-xs text-orange-800">
            Showing doubts around {fmtTime(focus.at)}
          </p>
        )}
        {shown.length ? (
          shown.map((d) => <DoubtCard key={d.id} d={d} showContext={false} />)
        ) : (
          <EmptyState icon="chat" title="No doubts yet">
            Stuck on something? Pause and ask; peers who finished this video get notified.
          </EmptyState>
        )}
      </aside>
    </div>
  );
}

/** Ask form with Part B "similar doubts already answered" check before posting. */
function AskDoubt({ videoId, durationSec, at, onClose }: { videoId: string; durationSec: number; at: number; onClose: () => void }) {
  const [t, setT] = useState(Math.round(at));
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [query, setQuery] = useState("");
  const navigate = useNavigate();
  const qc = useQueryClient();

  // Debounce similarity lookup on the title.
  useEffect(() => {
    const h = setTimeout(() => setQuery(title), 400);
    return () => clearTimeout(h);
  }, [title]);
  const similar = useQuery({
    queryKey: ["similar", videoId, t, query],
    queryFn: () => api<(DoubtSummary & { score: number })[]>(`/doubts/similar?videoId=${videoId}&t=${t}&q=${encodeURIComponent(query)}`),
  });

  const create = useMutation({
    mutationFn: () => api<{ id: string }>("/doubts", { method: "POST", body: { videoId, timestampSec: t, title, body } }),
    onSuccess: (d) => {
      qc.invalidateQueries({ queryKey: ["doubts"] });
      qc.invalidateQueries({ queryKey: ["hotspots", videoId] });
      navigate(`/doubts/${d.id}`);
    },
  });

  return (
    <div className="card space-y-3 !border-brand-200 ring-4 ring-brand-50">
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 font-semibold">
          <span className="rounded-lg bg-brand-100 p-1.5 text-brand-800">
            <Icon name="hand" className="h-4 w-4" />
          </span>
          Ask a doubt
        </h2>
        <button onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100" aria-label="Close">
          <Icon name="x" />
        </button>
      </div>

      <div className="flex items-center gap-2 text-sm text-slate-600">
        <span>Pinned at</span>
        <input
          type="number"
          min={0}
          max={durationSec}
          value={t}
          onChange={(e) => setT(Math.min(durationSec, Math.max(0, Number(e.target.value))))}
          className="input !w-20 !py-1"
          aria-label="Seconds"
        />
        <span>sec</span>
        <span className="chip bg-brand-50 font-mono text-brand-800 ring-1 ring-brand-100">{fmtTime(t)}</span>
      </div>

      <input className="input" placeholder="Your question in one line" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={160} />
      <textarea
        className="input"
        rows={3}
        placeholder="Add details: what you tried, the situation (no real patient names)"
        value={body}
        onChange={(e) => setBody(e.target.value)}
      />

      {!!similar.data?.length && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
          <p className="mb-2 text-sm font-semibold text-amber-900">Peers asked something similar near this moment:</p>
          <ul className="space-y-1.5">
            {similar.data.map((d) => (
              <li key={d.id}>
                <Link to={`/doubts/${d.id}`} className="flex items-center gap-2 rounded-lg bg-white/70 px-2 py-1.5 text-sm hover:bg-white">
                  <span className="font-mono text-xs text-brand-700">{fmtTime(d.timestampSec)}</span>
                  <span className="flex-1 truncate text-slate-800">{d.title}</span>
                  <StatusBadge status={d.status} />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}

      {create.error && <p className="text-sm text-red-600">{(create.error as Error).message}</p>}
      <div className="flex justify-end gap-2">
        <button className="btn-ghost" onClick={onClose}>
          Cancel
        </button>
        <button className="btn-primary" disabled={title.trim().length < 5 || !body.trim() || create.isPending} onClick={() => create.mutate()}>
          Post doubt
        </button>
      </div>
    </div>
  );
}
