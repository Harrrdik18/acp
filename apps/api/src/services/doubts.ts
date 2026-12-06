import type { Prisma } from "@prisma/client";
import { prisma, type Tx } from "../lib/prisma.js";
import { badRequest, notFound } from "../lib/errors.js";
import {
  type SessionUser,
  studentHasReachedVideo,
  visibleAnswerWhere,
  visibleDoubtWhere,
} from "../lib/access/visibility.js";
import { notifyNewDoubt } from "./notifications.js";
import { helperBadge, verifiedCounts } from "./help.js";

export type DoubtFilters = {
  courseId?: string;
  videoId?: string;
  status?: "OPEN" | "RESOLVED";
  q?: string;
};

export const doubtSummarySelect = {
  id: true,
  courseId: true,
  videoId: true,
  videoOrder: true,
  timestampSec: true,
  title: true,
  body: true,
  status: true,
  createdAt: true,
  removedAt: true,
  cohortId: true,
  author: { select: { id: true, name: true } },
  course: { select: { id: true, title: true } },
  video: { select: { id: true, title: true, order: true } },
  _count: { select: { answers: { where: { removedAt: null } } } },
} satisfies Prisma.DoubtSelect;

/** Browse doubts: by course, by video, or (no filter) across the whole cohort. */
export async function listDoubts(user: SessionUser, filters: DoubtFilters, db: Tx = prisma) {
  const scope = await visibleDoubtWhere(db, user);
  const where: Prisma.DoubtWhereInput = {
    AND: [
      scope,
      filters.courseId ? { courseId: filters.courseId } : {},
      filters.videoId ? { videoId: filters.videoId } : {},
      filters.status ? { status: filters.status } : {},
      filters.q
        ? {
            OR: [
              { title: { contains: filters.q, mode: "insensitive" } },
              { body: { contains: filters.q, mode: "insensitive" } },
            ],
          }
        : {},
    ],
  };
  return db.doubt.findMany({
    where,
    select: doubtSummarySelect,
    orderBy: [{ createdAt: "desc" }],
    take: 200,
  });
}

/** Load a doubt the user may see, or throw 404. Shared by reads and writes. */
export async function loadVisibleDoubt(db: Tx, user: SessionUser, doubtId: string) {
  const scope = await visibleDoubtWhere(db, user);
  const doubt = await db.doubt.findFirst({ where: { AND: [{ id: doubtId }, scope] } });
  if (!doubt) throw notFound("Doubt not found");
  return doubt;
}

export async function getDoubt(user: SessionUser, doubtId: string, db: Tx = prisma) {
  await loadVisibleDoubt(db, user, doubtId);
  const doubt = await db.doubt.findUniqueOrThrow({
    where: { id: doubtId },
    select: {
      ...doubtSummarySelect,
      acceptedAnswerId: true,
      answers: {
        where: visibleAnswerWhere(user),
        select: {
          id: true,
          body: true,
          createdAt: true,
          verifiedAt: true,
          removedAt: true,
          author: { select: { id: true, name: true, role: true } },
          verifiedBy: { select: { id: true, name: true } },
          _count: { select: { votes: true } },
          votes: { where: { userId: user.id }, select: { userId: true } },
        },
      },
    },
  });

  // Part B: Trusted helper badge, earned through trainer-verified answers.
  const helpers = await verifiedCounts(db, doubt.answers.map((a) => a.author.id));

  const answers = doubt.answers
    .map(({ votes, _count, ...a }) => ({
      ...a,
      author: { ...a.author, ...helperBadge(helpers.get(a.author.id) ?? 0) },
      voteCount: _count.votes,
      votedByMe: votes.length > 0,
      accepted: a.id === doubt.acceptedAnswerId,
      verified: a.verifiedAt !== null,
    }))
    // Accepted first, then trainer-verified, then by votes, then oldest.
    .sort(
      (a, b) =>
        Number(b.accepted) - Number(a.accepted) ||
        Number(b.verified) - Number(a.verified) ||
        b.voteCount - a.voteCount ||
        a.createdAt.getTime() - b.createdAt.getTime(),
    );

  return { ...doubt, answers };
}

export type CreateDoubtInput = {
  videoId: string;
  timestampSec: number;
  title: string;
  body: string;
};

export async function createDoubt(user: SessionUser, input: CreateDoubtInput) {
  if (user.role !== "STUDENT" || !user.cohortId) throw badRequest("Only students can raise doubts");
  const cohortId = user.cohortId;

  return prisma.$transaction(async (tx) => {
    const video = await tx.video.findUnique({ where: { id: input.videoId } });
    // Unknown video, a course outside the cohort, or a video not yet reached all look the same.
    if (!video || !(await studentHasReachedVideo(tx, user, video))) throw notFound("Video not found");
    if (input.timestampSec < 0 || input.timestampSec > video.durationSec)
      throw badRequest("Timestamp is outside the video");

    const doubt = await tx.doubt.create({
      data: {
        cohortId,
        courseId: video.courseId,
        videoId: video.id,
        videoOrder: video.order,
        timestampSec: Math.round(input.timestampSec),
        authorId: user.id,
        title: input.title.trim(),
        body: input.body.trim(),
      },
    });
    await notifyNewDoubt(tx, doubt);
    return doubt;
  });
}

/**
 * Part B: before posting, show doubts already raised near this moment.
 * Same visibility scope; nearby timestamp (±60s) or shared keywords.
 */
export async function similarDoubts(
  user: SessionUser,
  params: { videoId: string; timestampSec: number; q?: string },
  db: Tx = prisma,
) {
  const scope = await visibleDoubtWhere(db, user);
  const words = (params.q ?? "")
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length >= 4)
    .slice(0, 6);

  const candidates = await db.doubt.findMany({
    where: {
      AND: [
        scope,
        { videoId: params.videoId },
        {
          OR: [
            { timestampSec: { gte: params.timestampSec - 60, lte: params.timestampSec + 60 } },
            ...words.map((w) => ({ title: { contains: w, mode: "insensitive" as const } })),
          ],
        },
      ],
    },
    select: doubtSummarySelect,
    take: 20,
  });

  const score = (d: (typeof candidates)[number]) => {
    const text = `${d.title} ${d.body}`.toLowerCase();
    const keywordHits = words.filter((w) => text.includes(w)).length;
    const closeness = Math.max(0, 60 - Math.abs(d.timestampSec - params.timestampSec)) / 60;
    const resolvedBonus = d.status === "RESOLVED" ? 0.5 : 0;
    return keywordHits * 2 + closeness + resolvedBonus;
  };
  return candidates
    .map((d) => ({ ...d, score: score(d) }))
    .filter((d) => d.score > 0.3)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);
}

/**
 * Part B: confusion hotspots — doubts bucketed along the video timeline.
 * Uses the caller's visibility scope, so students only see their cohort's data.
 */
export async function videoHotspots(user: SessionUser, videoId: string, db: Tx = prisma) {
  const video = await db.video.findUnique({ where: { id: videoId } });
  if (!video) throw notFound("Video not found");
  if (user.role === "STUDENT" && !(await studentHasReachedVideo(db, user, video)))
    throw notFound("Video not found");

  const scope = await visibleDoubtWhere(db, user);
  const doubts = await db.doubt.findMany({
    where: { AND: [scope, { videoId }] },
    select: { id: true, timestampSec: true, title: true, status: true },
    orderBy: { timestampSec: "asc" },
  });

  // ~20 buckets per video, at least 2s wide (10s clip → 2s buckets, 10min lesson → 30s buckets).
  const bucketSec = Math.max(2, Math.ceil(video.durationSec / 20));
  const buckets = new Map<number, { startSec: number; count: number; open: number; doubtIds: string[] }>();
  for (const d of doubts) {
    const start = Math.floor(d.timestampSec / bucketSec) * bucketSec;
    const b = buckets.get(start) ?? { startSec: start, count: 0, open: 0, doubtIds: [] };
    b.count++;
    if (d.status === "OPEN") b.open++;
    b.doubtIds.push(d.id);
    buckets.set(start, b);
  }
  const max = Math.max(1, ...[...buckets.values()].map((b) => b.count));
  return {
    videoId,
    durationSec: video.durationSec,
    bucketSec,
    markers: doubts,
    buckets: [...buckets.values()].map((b) => ({
      ...b,
      endSec: Math.min(video.durationSec, b.startSec + bucketSec),
      intensity: b.count / max,
      hot: b.count >= 2,
    })),
  };
}
