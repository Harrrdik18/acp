import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api, ApiError, fmtTime, timeAgo, type AnswerItem, type DoubtDetail, type Me } from "../api/client";
import { Avatar, EmptyState, StatusBadge, TimePill } from "../components/ui";
import { Icon } from "../components/Icon";

export function DoubtDetailPage({ me }: { me: Me }) {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const key = ["doubt", id];
  const { data: d, error } = useQuery({ queryKey: key, queryFn: () => api<DoubtDetail>(`/doubts/${id}`) });
  const [body, setBody] = useState("");

  const refresh = () => {
    qc.invalidateQueries({ queryKey: key });
    qc.invalidateQueries({ queryKey: ["doubts"] });
    qc.invalidateQueries({ queryKey: ["trainerQueue"] });
    qc.invalidateQueries({ queryKey: ["hotspots"] });
    qc.invalidateQueries({ queryKey: ["help"] });
  };
  const act = useMutation({
    mutationFn: ({ path, method = "POST", payload }: { path: string; method?: string; payload?: unknown }) =>
      api(path, { method, body: payload }),
    onSuccess: refresh,
  });
  const answer = useMutation({
    mutationFn: () => api(`/doubts/${id}/answers`, { method: "POST", body: { body } }),
    onSuccess: () => {
      setBody("");
      refresh();
    },
  });

  if (error instanceof ApiError && error.status === 404)
    return (
      <EmptyState icon="lock" title="This doubt isn't available to you">
        It may belong to another cohort, have been removed, or be on a video you haven't reached yet.
      </EmptyState>
    );
  if (!d)
    return (
      <div className="card space-y-3">
        <div className="skeleton h-3 w-1/3" />
        <div className="skeleton h-6 w-2/3" />
        <div className="skeleton h-16 w-full" />
      </div>
    );

  const isAuthor = d.author.id === me.id;
  const isTrainer = me.role === "TRAINER";

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <button onClick={() => navigate(-1)} className="inline-flex items-center gap-1 text-sm font-medium text-slate-500 hover:text-brand-700">
        <Icon name="back" /> Back
      </button>

      {/* Question */}
      <article className={`card !p-5 ${d.removedAt ? "opacity-70" : ""}`}>
        <Link
          to={`/video/${d.videoId}`}
          className="inline-flex flex-wrap items-center gap-1.5 rounded-lg bg-slate-50 px-2 py-1 text-xs text-slate-600 ring-1 ring-slate-200 hover:bg-brand-50 hover:text-brand-800"
        >
          <Icon name="play" filled className="h-3 w-3" />
          {d.course.title}
          <Icon name="chevron" className="h-3 w-3" />
          Video {d.video.order}: {d.video.title}
          <Icon name="chevron" className="h-3 w-3" />
          <span className="font-mono font-semibold">{fmtTime(d.timestampSec)}</span>
        </Link>

        <div className="mt-3 flex items-start justify-between gap-3">
          <h1 className="text-xl font-bold leading-snug tracking-tight">{d.title}</h1>
          <StatusBadge status={d.status} />
        </div>

        <div className="mt-3 text-[15px] leading-relaxed text-slate-700">
            <p className="whitespace-pre-wrap">{d.body}</p>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
          <div className="flex items-center gap-2 text-sm">
            <Avatar name={d.author.name} size="sm" />
            <span className="font-medium">{d.author.name.replace(/\s*\(.*\)/, "")}</span>
            <span className="text-slate-400">· asked {timeAgo(d.createdAt)}</span>
            <TimePill>{fmtTime(d.timestampSec)}</TimePill>
          </div>
          {isTrainer && !d.removedAt && (
            <button className="btn-danger btn-sm" onClick={() => act.mutate({ path: `/doubts/${d.id}`, method: "DELETE" })}>
              <Icon name="trash" className="h-3.5 w-3.5" /> Remove doubt
            </button>
          )}
        </div>
        {d.removedAt && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">Removed by a trainer. Hidden from students.</p>}
      </article>

      {/* Answers */}
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">
          {d.answers.length} answer{d.answers.length === 1 ? "" : "s"}
        </h2>
        {d.answers.length > 1 && <span className="text-xs text-slate-500">Accepted and trainer-verified answers first</span>}
      </div>

      {d.answers.length === 0 && (
        <EmptyState icon="chat" title="No answers yet">
          {isAuthor ? "Peers who finished this video have been notified." : "Be the first to help."}
        </EmptyState>
      )}

      <div className="space-y-3">
        {d.answers.map((a) => (
          <AnswerCard
            key={a.id}
            a={a}
            me={me}
            canAccept={isAuthor && !a.removedAt && !a.accepted}
            onVote={() => act.mutate({ path: `/answers/${a.id}/vote` })}
            onAccept={() => act.mutate({ path: `/doubts/${d.id}/accept`, payload: { answerId: a.id } })}
            onVerify={(verified) => act.mutate({ path: `/answers/${a.id}/verify`, payload: { verified } })}
            onRemove={() => act.mutate({ path: `/answers/${a.id}`, method: "DELETE" })}
          />
        ))}
      </div>
      {act.error && <p className="text-sm text-red-600">{(act.error as Error).message}</p>}

      {!d.removedAt && (
        <div className="card space-y-3">
          <div className="flex items-center gap-2">
            <Avatar name={me.name} size="sm" trainer={isTrainer} />
            <span className="text-sm font-semibold">{isTrainer ? "Answer as trainer" : "Your answer"}</span>
          </div>
          <textarea
            className="input"
            rows={3}
            placeholder={isTrainer ? "Answer as trainer…" : "Help your peer: share what you know"}
            value={body}
            onChange={(e) => setBody(e.target.value)}
          />
          <div className="flex justify-end">
            <button className="btn-primary" disabled={!body.trim() || answer.isPending} onClick={() => answer.mutate()}>
              Post answer
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function AnswerCard({
  a,
  me,
  canAccept,
  onVote,
  onAccept,
  onVerify,
  onRemove,
}: {
  a: AnswerItem;
  me: Me;
  canAccept: boolean;
  onVote: () => void;
  onAccept: () => void;
  onVerify: (v: boolean) => void;
  onRemove: () => void;
}) {
  const isTrainer = me.role === "TRAINER";
  const removed = !!a.removedAt;
  const canVote = !removed && a.author.id !== me.id && !isTrainer;
  const border = removed ? "!border-red-200 bg-red-50/30" : a.accepted ? "!border-emerald-300 ring-2 ring-emerald-50" : a.verified ? "!border-brand-200" : "";

  return (
    <div className={`card flex gap-3 ${border} ${removed ? "opacity-60" : ""}`}>
      {/* Vote column */}
      <div className="flex flex-col items-center gap-1">
        <button
          onClick={onVote}
          disabled={!canVote}
          aria-label="Upvote"
          title={canVote ? "Upvote" : isTrainer ? "Trainers verify instead of voting" : "You can't vote on this"}
          className={`flex h-9 w-9 items-center justify-center rounded-xl border transition ${
            a.votedByMe ? "border-brand-600 bg-brand-600 text-white" : "border-slate-200 text-slate-500 hover:border-brand-300 hover:text-brand-700"
          } disabled:cursor-default disabled:hover:border-slate-200 disabled:hover:text-slate-500`}
        >
          <Icon name="up" />
        </button>
        <span className="text-sm font-semibold tabular-nums text-slate-700">{a.voteCount}</span>
        {a.accepted && (
          <span className="mt-1 text-emerald-600" title="Accepted by asker">
            <Icon name="checkCircle" className="h-5 w-5" />
          </span>
        )}
      </div>

      <div className="min-w-0 flex-1">
        {(a.accepted || a.verified || removed || a.author.role === "TRAINER") && (
          <div className="mb-2 flex flex-wrap gap-1.5">
            {a.accepted && (
              <span className="chip bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200">
                <Icon name="check" className="h-3 w-3" /> Accepted by asker
              </span>
            )}
            {a.verified && (
              <span className="chip bg-brand-50 text-brand-800 ring-1 ring-brand-200">
                <Icon name="shield" className="h-3 w-3" /> Verified by {a.verifiedBy?.name.replace(/\s*\(.*\)/, "") ?? "trainer"}
              </span>
            )}
            {a.author.role === "TRAINER" && <span className="chip bg-brand-700 text-white">Trainer</span>}
            {removed && <span className="chip bg-red-100 text-red-700">Removed</span>}
          </div>
        )}

        <div className="text-[15px] leading-relaxed text-slate-800">
            <p className="whitespace-pre-wrap">{a.body}</p>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Avatar name={a.author.name} size="sm" trainer={a.author.role === "TRAINER"} />
          <span className="text-xs text-slate-500">
            <span className="font-medium text-slate-700">{a.author.name.replace(/\s*\(.*\)/, "")}</span> · {timeAgo(a.createdAt)}
          </span>
          <HelperBadge author={a.author} />
          <span className="flex-1" />
          {canAccept && (
            <button className="btn-soft btn-sm" onClick={onAccept}>
              <Icon name="check" className="h-3.5 w-3.5" /> Accept as most helpful
            </button>
          )}
          {isTrainer && !removed && (
            <>
              <button className={a.verified ? "btn-ghost btn-sm" : "btn-soft btn-sm"} onClick={() => onVerify(!a.verified)}>
                {a.verified ? "Unverify" : "✓ Verify"}
              </button>
              <button className="btn-danger btn-sm" onClick={onRemove}>
                <Icon name="trash" className="h-3.5 w-3.5" />
                Remove
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/** Part B: recognition comes from trainer verification, not popularity. */
function HelperBadge({ author }: { author: AnswerItem["author"] }) {
  if (author.role === "TRAINER") return null;
  if (author.trustedHelper)
    return (
      <span className="chip bg-violet-50 text-violet-700 ring-1 ring-violet-200" title={`${author.verifiedCount} answers verified by trainers`}>
        <Icon name="shield" className="h-3 w-3" /> Trusted helper
      </span>
    );
  if (author.verifiedCount > 0)
    return (
      <span className="chip bg-slate-100 text-slate-600" title="Answers verified by trainers">
        {author.verifiedCount} verified
      </span>
    );
  return null;
}
