import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { api, fmtTime, type CourseItem, type Me } from "../api/client";
import { PageHeader, ProgressBar, Skeleton } from "../components/ui";
import { Icon } from "../components/Icon";
import { useHelpFeed } from "./Help";

/** Student home: courses in my cohort, progress, and which videos are unlocked. */
export function Home({ me }: { me: Me }) {
  const { data: courses = [], isLoading } = useQuery({ queryKey: ["courses"], queryFn: () => api<CourseItem[]>("/courses") });
  const firstName = me.name.split(" ")[0];
  const help = useHelpFeed(me).data;
  const waiting = help?.doubts.length ?? 0;
  const unanswered = help?.doubts.filter((d) => d._count.answers === 0).length ?? 0;

  // "Continue" = the first unlocked, not-yet-completed video across courses.
  const next = courses
    .flatMap((c) => c.videos.filter((v) => !v.locked && !v.completed).map((v) => ({ ...v, course: c.title })))
    .at(0);
  const total = courses.reduce((n, c) => n + c.videos.length, 0);
  const done = courses.reduce((n, c) => n + c.completedCount, 0);

  return (
    <div>
      <PageHeader title={`Hi ${firstName} 👋`} subtitle={`${done} of ${total} lessons completed across your courses`} />

      {next && (
        <Link
          to={`/video/${next.id}`}
          className="mb-5 flex items-center gap-4 rounded-2xl bg-gradient-to-r from-brand-700 to-brand-900 p-4 text-white shadow-md transition hover:shadow-lg"
        >
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white/15">
            <Icon name="play" filled className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-medium text-brand-100">Continue learning · {next.course}</div>
            <div className="truncate font-semibold">
              {next.order}. {next.title}
            </div>
          </div>
          <Icon name="chevron" className="h-5 w-5 text-brand-100" />
        </Link>
      )}

      {waiting > 0 && (
        <Link
          to="/help"
          className="mb-5 flex items-center gap-3 rounded-2xl border border-orange-200 bg-orange-50 p-3 text-orange-900 transition hover:bg-orange-100"
        >
          <span className="rounded-xl bg-orange-500 p-2 text-white">
            <Icon name="hand" className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1 text-sm">
            <div className="font-semibold">
              {waiting} peer{waiting === 1 ? " needs" : "s need"} help on lessons you've finished
            </div>
            <div className="text-xs text-orange-800/80">
              {unanswered > 0 ? `${unanswered} with no answer yet. ` : ""}A 1-minute answer could unblock them.
            </div>
          </div>
          <Icon name="chevron" className="h-5 w-5 text-orange-400" />
        </Link>
      )}

      {isLoading ? (
        <Skeleton lines={3} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {courses.map((c) => (
            <section key={c.id} className="card flex flex-col">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="font-semibold leading-snug">{c.title}</h2>
                  <p className="mt-0.5 text-xs text-slate-500">{c.trainer.name.replace(/\s*\(.*\)/, "")} · Trainer</p>
                </div>
                <span className="chip bg-slate-100 text-slate-600">
                  {c.completedCount}/{c.videos.length}
                </span>
              </div>
              <ProgressBar value={c.completedCount / c.videos.length} className="mt-3" />

              <ol className="mt-3 flex-1 space-y-1">
                {c.videos.map((v) => {
                  const current = !v.locked && !v.completed;
                  return (
                    <li key={v.id}>
                      {v.locked ? (
                        <div className="flex items-center gap-3 rounded-xl px-2 py-2 text-slate-400" title="Finish the previous video to unlock">
                          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-100">
                            <Icon name="lock" className="h-3.5 w-3.5" />
                          </span>
                          <span className="flex-1 text-sm">
                            {v.order}. {v.title}
                          </span>
                        </div>
                      ) : (
                        <Link
                          to={`/video/${v.id}`}
                          className={`flex items-center gap-3 rounded-xl px-2 py-2 transition hover:bg-slate-50 ${current ? "bg-brand-50/60 ring-1 ring-brand-100" : ""}`}
                        >
                          <span
                            className={`flex h-7 w-7 items-center justify-center rounded-full ${
                              v.completed ? "bg-emerald-100 text-emerald-700" : "bg-brand-700 text-white"
                            }`}
                          >
                            <Icon name={v.completed ? "check" : "play"} filled={!v.completed} className="h-3.5 w-3.5" />
                          </span>
                          <span className="flex-1 text-sm font-medium">
                            {v.order}. {v.title}
                          </span>
                          <span className="text-xs tabular-nums text-slate-400">{fmtTime(v.durationSec)}</span>
                        </Link>
                      )}
                    </li>
                  );
                })}
              </ol>

              <Link to={`/doubts?courseId=${c.id}`} className="btn-soft btn-sm mt-3 self-start">
                <Icon name="chat" className="h-3.5 w-3.5" /> Course doubts
              </Link>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
