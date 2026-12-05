import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { api, type CourseItem, type DoubtSummary, type Hotspots } from "../api/client";
import { DoubtCard } from "../components/DoubtCard";
import { Timeline } from "../components/Timeline";
import { EmptyState, PageHeader, Skeleton, Stat } from "../components/ui";

/** Trainer home: stats, unresolved queue, per-video confusion heatmaps (Part B). */
export function TrainerDashboard() {
  const [courseId, setCourseId] = useState("");
  const { data: courses = [] } = useQuery({ queryKey: ["courses"], queryFn: () => api<CourseItem[]>("/courses") });
  const { data: all = [] } = useQuery({ queryKey: ["doubts", "trainer-all"], queryFn: () => api<DoubtSummary[]>("/doubts") });
  const { data: queue = [], isLoading } = useQuery({
    queryKey: ["trainerQueue", courseId],
    queryFn: () => api<DoubtSummary[]>(`/trainer/queue${courseId ? `?courseId=${courseId}` : ""}`),
  });

  const live = all.filter((d) => !d.removedAt);
  const open = live.filter((d) => d.status === "OPEN");
  const unanswered = open.filter((d) => d._count.answers === 0).length;
  const resolvedPct = live.length ? Math.round(((live.length - open.length) / live.length) * 100) : 0;
  const courseOptions = [...new Map(courses.map((c) => [c.id, c])).values()];

  return (
    <div className="space-y-8">
      <div>
        <PageHeader title="Trainer dashboard" subtitle="Unresolved doubts and the moments where learners get stuck, in the courses you teach" />
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat label="Open doubts" value={open.length} icon="inbox" tone="amber" />
          <Stat label="No answer yet" value={unanswered} icon="chat" tone="orange" />
          <Stat label="Resolved" value={`${resolvedPct}%`} icon="checkCircle" tone="emerald" />
          <Stat label="Courses you teach" value={courses.length} icon="book" />
        </div>
      </div>

      <section>
        <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold">Unresolved doubts ({queue.length})</h2>
            <p className="text-xs text-slate-500">Oldest first: these have waited longest.</p>
          </div>
          <select className="input !w-auto" value={courseId} onChange={(e) => setCourseId(e.target.value)} aria-label="Course">
            <option value="">All my courses</option>
            {courseOptions.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>
        </div>
        {isLoading ? (
          <Skeleton lines={3} />
        ) : queue.length ? (
          <div className="space-y-2">
            {queue.map((d) => (
              <DoubtCard key={d.id} d={d} />
            ))}
          </div>
        ) : (
          <EmptyState icon="checkCircle" title="All caught up 🎉">
            Every doubt in your courses has an accepted answer.
          </EmptyState>
        )}
      </section>

      <section>
        <h2 className="text-lg font-semibold">Where learners get stuck</h2>
        <p className="mb-3 text-xs text-slate-500">Doubts plotted on each video's timeline. Dense orange bands are moments worth re-explaining.</p>
        <div className="grid gap-4 md:grid-cols-2">
          {courses.map((c) => (
            <div key={`${c.cohort.id}-${c.id}`} className="card space-y-4">
              <div>
                <div className="font-semibold">{c.title}</div>
                <div className="text-xs text-slate-500">{c.cohort.name}</div>
              </div>
              {c.videos.map((v) => (
                <VideoHeat key={v.id} videoId={v.id} title={`${v.order}. ${v.title}`} />
              ))}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function VideoHeat({ videoId, title }: { videoId: string; title: string }) {
  const navigate = useNavigate();
  const { data } = useQuery({ queryKey: ["hotspots", videoId], queryFn: () => api<Hotspots>(`/videos/${videoId}/hotspots`) });
  if (!data) return <div className="skeleton h-10 w-full" />;
  return (
    <div>
      <button className="mb-1 text-left text-sm font-medium text-slate-700 hover:text-brand-700 hover:underline" onClick={() => navigate(`/video/${videoId}`)}>
        {title}
      </button>
      <Timeline data={data} compact onSeek={(_s, ids) => ids[0] && navigate(`/doubts/${ids[0]}`)} />
    </div>
  );
}
