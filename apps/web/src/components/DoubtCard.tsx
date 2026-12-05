import { Link } from "react-router-dom";
import { fmtTime, timeAgo, type DoubtSummary } from "../api/client";
import { Avatar, StatusBadge, TimePill } from "./ui";
import { Icon } from "./Icon";

export function DoubtCard({ d, showContext = true }: { d: DoubtSummary; showContext?: boolean }) {
  return (
    <Link to={`/doubts/${d.id}`} className={`card card-hover block ${d.removedAt ? "opacity-60" : ""}`}>
      <div className="flex items-start gap-3">
        <Avatar name={d.author.name} />
        <div className="min-w-0 flex-1">
          {showContext && (
            <div className="mb-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
              <span className="font-medium text-slate-600">{d.course.title}</span>
              <Icon name="chevron" className="h-3 w-3" />
              <span className="truncate">
                Video {d.video.order}: {d.video.title}
              </span>
            </div>
          )}
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-semibold leading-snug text-slate-900">{d.title}</h3>
            <StatusBadge status={d.status} />
          </div>
          <p className="mt-1 line-clamp-2 text-sm text-slate-600">{d.body}</p>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
            <TimePill>{fmtTime(d.timestampSec)}</TimePill>
            <span>{d.author.name.replace(/\s*\(.*\)/, "")}</span>
            <span>{timeAgo(d.createdAt)}</span>
            <span className="inline-flex items-center gap-1">
              <Icon name="chat" className="h-3.5 w-3.5" /> {d._count.answers}
            </span>
            {d.removedAt && <span className="chip bg-red-50 text-red-700">Removed</span>}
          </div>
        </div>
      </div>
    </Link>
  );
}
