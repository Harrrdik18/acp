import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { api, fmtTime, timeAgo, type HelpFeed, type Me } from "../api/client";
import { Avatar, EmptyState, PageHeader, Skeleton, Stat, TimePill } from "../components/ui";
import { Icon } from "../components/Icon";

export function useHelpFeed(me: Me | null | undefined) {
  return useQuery({
    queryKey: ["help", me?.id],
    queryFn: () => api<HelpFeed>("/help"),
    enabled: me?.role === "STUDENT",
    refetchInterval: 30_000,
  });
}

/**
 * Part B: "You can help". Open doubts on videos this student has already
 * completed, so they know the material, unanswered and longest-waiting first.
 */
export function Help({ me }: { me: Me }) {
  const { data, isLoading } = useHelpFeed(me);
  const stats = data?.stats;
  const doubts = data?.doubts ?? [];

  return (
    <div>
      <PageHeader
        title="You can help"
        subtitle="Peers in your cohort are stuck on lessons you've already finished. A quick answer from you saves them waiting for a trainer."
      />

      {stats && (
        <div className="mb-6 grid gap-3 md:grid-cols-[1fr_1fr_1fr_1.4fr]">
          <Stat label="Answers given" value={stats.answersGiven} icon="chat" />
          <Stat label="Accepted by askers" value={stats.accepted} icon="checkCircle" tone="emerald" />
          <Stat label="Verified by trainers" value={stats.verifiedCount} icon="shield" tone="amber" />
          <div
            className={`card flex items-center gap-3 !p-3 ${
              stats.trustedHelper ? "!border-violet-200 bg-gradient-to-br from-violet-50 to-white" : ""
            }`}
          >
            <span className={`rounded-xl p-2 ${stats.trustedHelper ? "bg-violet-600 text-white" : "bg-slate-100 text-slate-400"}`}>
              <Icon name="shield" className="h-5 w-5" />
            </span>
            <div>
              <div className="font-semibold">{stats.trustedHelper ? "Trusted helper" : "Trusted helper badge"}</div>
              <div className="text-xs text-slate-500">
                {stats.trustedHelper
                  ? "Shown next to your answers. Earned through trainer-verified answers."
                  : `${stats.toNextBadge} more trainer-verified answer${stats.toNextBadge === 1 ? "" : "s"} to earn it. Votes don't count, accuracy does.`}
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="mb-2 flex items-center justify-between">
        <h2 className="font-semibold">
          Waiting for an answer <span className="font-normal text-slate-400">({doubts.length})</span>
        </h2>
        <span className="text-xs text-slate-500">Unanswered first, then longest waiting</span>
      </div>

      {isLoading ? (
        <Skeleton lines={3} />
      ) : doubts.length === 0 ? (
        <EmptyState icon="checkCircle" title="Nothing waiting on you right now">
          When a peer asks about a lesson you've completed, it shows up here and you'll get a notification.
        </EmptyState>
      ) : (
        <div className="space-y-2">
          {doubts.map((d) => {
            const unanswered = d._count.answers === 0;
            return (
              <Link key={d.id} to={`/doubts/${d.id}`} className="card card-hover flex items-start gap-3">
                <Avatar name={d.author.name} />
                <div className="min-w-0 flex-1">
                  <div className="mb-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                    <span className="font-medium text-slate-600">{d.course.title}</span>
                    <Icon name="chevron" className="h-3 w-3" />
                    <span className="truncate">
                      Video {d.video.order}: {d.video.title}
                    </span>
                    <span className="chip bg-emerald-50 text-emerald-700">
                      <Icon name="check" className="h-3 w-3" /> you've completed this
                    </span>
                  </div>
                  <h3 className="font-semibold leading-snug">{d.title}</h3>
                  <p className="mt-1 line-clamp-2 text-sm text-slate-600">{d.body}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                    <TimePill>{fmtTime(d.timestampSec)}</TimePill>
                    <span>
                      {d.author.name.replace(/\s*\(.*\)/, "")} · waiting {timeAgo(d.createdAt).replace(" ago", "")}
                    </span>
                    {unanswered ? (
                      <span className="chip bg-orange-50 text-orange-700 ring-1 ring-orange-200">No answers yet</span>
                    ) : (
                      <span className="inline-flex items-center gap-1">
                        <Icon name="chat" className="h-3.5 w-3.5" /> {d._count.answers}, not resolved
                      </span>
                    )}
                  </div>
                </div>
                <span className="btn-soft btn-sm hidden self-center sm:inline-flex">Answer</span>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
