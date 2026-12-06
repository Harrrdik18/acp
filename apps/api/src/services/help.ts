/**
 * Part B: "You can help" — route each open doubt to the peers best placed to
 * answer it, and recognise helpers by *trainer-verified* answers (not votes).
 *
 * A student's feed = open, not-removed doubts in their cohort, on videos they
 * have COMPLETED (so they've seen the material and nothing is a spoiler),
 * not asked by them, and not already answered by them.
 * Ordered: no answers yet first, then the ones that have waited longest.
 */
import type { Prisma } from "@prisma/client";
import { prisma, type Tx } from "../lib/prisma.js";
import { forbidden } from "../lib/errors.js";
import { type SessionUser, visibleDoubtWhere } from "../lib/access/visibility.js";
import { doubtSummarySelect } from "./doubts.js";

/** Verified answers needed for the "Trusted helper" badge. */
export const TRUSTED_HELPER_THRESHOLD = 2;

/** userId -> number of their answers a trainer verified (removed answers don't count). */
export async function verifiedCounts(db: Tx, userIds: string[]) {
  const ids = [...new Set(userIds)];
  if (ids.length === 0) return new Map<string, number>();
  const rows = await db.answer.groupBy({
    by: ["authorId"],
    where: { authorId: { in: ids }, verifiedAt: { not: null }, removedAt: null },
    _count: { _all: true },
  });
  return new Map(rows.map((r) => [r.authorId, r._count._all]));
}

export function helperBadge(verifiedCount: number) {
  return { verifiedCount, trustedHelper: verifiedCount >= TRUSTED_HELPER_THRESHOLD };
}

export async function helpFeed(user: SessionUser, db: Tx = prisma) {
  if (user.role !== "STUDENT" || !user.cohortId) throw forbidden("Students only");

  const completed = await db.videoProgress.findMany({
    where: { studentId: user.id, completedAt: { not: null } },
    select: { videoId: true },
  });
  const completedVideoIds = completed.map((c) => c.videoId);

  const scope = await visibleDoubtWhere(db, user); // belt and braces: same cohort/progress rules
  const where: Prisma.DoubtWhereInput = {
    AND: [
      scope,
      {
        status: "OPEN",
        removedAt: null,
        authorId: { not: user.id },
        videoId: { in: completedVideoIds },
        answers: { none: { authorId: user.id, removedAt: null } },
      },
    ],
  };

  const [doubts, answersGiven, accepted, verified] = await Promise.all([
    db.doubt.findMany({ where, select: doubtSummarySelect, take: 100 }),
    db.answer.count({ where: { authorId: user.id, removedAt: null } }),
    db.doubt.count({ where: { acceptedAnswer: { authorId: user.id }, removedAt: null } }),
    db.answer.count({ where: { authorId: user.id, verifiedAt: { not: null }, removedAt: null } }),
  ]);

  doubts.sort(
    (a, b) =>
      Number(a._count.answers > 0) - Number(b._count.answers > 0) || a.createdAt.getTime() - b.createdAt.getTime(),
  );

  return {
    doubts,
    stats: {
      answersGiven,
      accepted,
      ...helperBadge(verified),
      toNextBadge: Math.max(0, TRUSTED_HELPER_THRESHOLD - verified),
    },
  };
}
