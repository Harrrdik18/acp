import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { api, type CourseItem, type DoubtSummary, type Me } from "../api/client";
import { DoubtCard } from "../components/DoubtCard";
import { EmptyState, PageHeader, Skeleton } from "../components/ui";
import { Icon } from "../components/Icon";

/** Browse doubts across the cohort, by course, or by video. All filtering is enforced server-side. */
export function CohortFeed({ me }: { me: Me }) {
  const [params, setParams] = useSearchParams();
  const courseId = params.get("courseId") ?? "";
  const videoId = params.get("videoId") ?? "";
  const status = params.get("status") ?? "";
  const q = params.get("q") ?? "";

  const { data: courses = [] } = useQuery({ queryKey: ["courses"], queryFn: () => api<CourseItem[]>("/courses") });
  const qs = new URLSearchParams(Object.entries({ courseId, videoId, status, q }).filter(([, v]) => v)).toString();
  const { data: doubts = [], isLoading } = useQuery({
    queryKey: ["doubts", qs],
    queryFn: () => api<DoubtSummary[]>(`/doubts${qs ? `?${qs}` : ""}`),
  });

  const set = (k: string, v: string) => {
    const next = new URLSearchParams(params);
    if (v) next.set(k, v);
    else next.delete(k);
    if (k === "courseId") next.delete("videoId");
    setParams(next, { replace: true });
  };
  const course = courses.find((c) => c.id === courseId);
  // Unique courses (a trainer may teach the same course in two cohorts).
  const courseOptions = [...new Map(courses.map((c) => [c.id, c])).values()];
  const openCount = doubts.filter((d) => d.status === "OPEN").length;

  return (
    <div>
      <PageHeader
        title={me.role === "TRAINER" ? "Doubts in your courses" : "Cohort doubts"}
        subtitle={
          me.role === "STUDENT" ? (
            <span className="inline-flex items-center gap-1">
              <Icon name="lock" className="h-3.5 w-3.5" /> Only your cohort, only videos you've reached. No spoilers.
            </span>
          ) : (
            "Every doubt in the cohort-course offerings you teach"
          )
        }
      />

      {/* Course pills */}
      <div className="-mx-4 mb-3 flex gap-2 overflow-x-auto px-4 pb-1">
        {[{ id: "", title: "All courses" }, ...courseOptions].map((c) => (
          <button
            key={c.id || "all"}
            onClick={() => set("courseId", c.id)}
            className={`shrink-0 rounded-full px-3.5 py-1.5 text-sm font-medium transition ${
              courseId === c.id ? "bg-brand-700 text-white shadow-sm" : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
            }`}
          >
            {c.title}
          </button>
        ))}
      </div>

      <div className="card mb-4 grid grid-cols-1 gap-2 !p-2 sm:grid-cols-[1fr_auto_1fr]">
        <select className="input" value={videoId} onChange={(e) => set("videoId", e.target.value)} disabled={!course} aria-label="Video">
          <option value="">{course ? "All videos" : "Pick a course to filter by video"}</option>
          {course?.videos.map((v) => (
            <option key={v.id} value={v.id} disabled={v.locked}>
              {v.order}. {v.title}
              {v.locked ? " (locked)" : ""}
            </option>
          ))}
        </select>
        <div className="flex rounded-xl bg-slate-100 p-0.5 text-sm">
          {[
            ["", "All"],
            ["OPEN", "Open"],
            ["RESOLVED", "Resolved"],
          ].map(([v, label]) => (
            <button
              key={v || "all"}
              onClick={() => set("status", v)}
              className={`rounded-lg px-3 py-1.5 font-medium transition ${status === v ? "bg-white text-slate-900 shadow-sm" : "text-slate-500"}`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="relative">
          <Icon name="search" className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            className="input pl-9"
            placeholder="Search doubts… (press Enter)"
            defaultValue={q}
            onKeyDown={(e) => e.key === "Enter" && set("q", e.currentTarget.value)}
          />
        </div>
      </div>

      {!isLoading && doubts.length > 0 && (
        <p className="mb-2 text-xs text-slate-500">
          {doubts.length} doubt{doubts.length === 1 ? "" : "s"} · {openCount} open
        </p>
      )}

      {isLoading ? (
        <Skeleton lines={4} />
      ) : doubts.length === 0 ? (
        <EmptyState icon="chat" title="No doubts here yet">
          Doubts appear here as your cohort asks them on videos you've reached.
        </EmptyState>
      ) : (
        <div className="space-y-2">
          {doubts.map((d) => (
            <DoubtCard key={d.id} d={d} />
          ))}
        </div>
      )}
    </div>
  );
}
