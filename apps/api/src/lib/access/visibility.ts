/**
 * THE single place that decides who can see which doubts and answers.
 *
 * Every read or write of Doubt/Answer in services/ goes through these helpers.
 * scripts/check-access.mjs fails CI if any file outside services/ touches
 * prisma.doubt / prisma.answer directly.
 *
 * Rules (from the brief, §4.3 and §4.4):
 *  - Students see doubts only in their own cohort.
 *  - Students see a doubt only once they have *reached* its video:
 *      video.order <= (highest completed order in that course) + 1
 *    i.e. completed videos plus the one they are currently on.
 *  - Removed (soft-deleted) doubts/answers are hidden from students.
 *  - Trainers see/moderate doubts only in the cohort-course offerings they teach.
 */
import type { Prisma } from "@prisma/client";
import type { Tx } from "../prisma.js";

export type SessionUser = {
  id: string;
  role: "STUDENT" | "TRAINER";
  cohortId: string | null;
};

/** courseId -> highest video order the student may see. */
export async function reachedOrders(db: Tx, studentId: string, courseIds?: string[]) {
  const completed = await db.videoProgress.findMany({
    where: {
      studentId,
      completedAt: { not: null },
      ...(courseIds ? { video: { courseId: { in: courseIds } } } : {}),
    },
    select: { video: { select: { courseId: true, order: true } } },
  });
  const maxCompleted = new Map<string, number>();
  for (const p of completed) {
    const prev = maxCompleted.get(p.video.courseId) ?? 0;
    maxCompleted.set(p.video.courseId, Math.max(prev, p.video.order));
  }
  return maxCompleted;
}

/** Highest order reachable in a course: completed + the current one. Orders start at 1. */
export function reachedOrderFor(maxCompleted: Map<string, number>, courseId: string) {
  return (maxCompleted.get(courseId) ?? 0) + 1;
}

/** Course ids that the student's cohort actually runs. */
async function cohortCourseIds(db: Tx, cohortId: string) {
  const offerings = await db.cohortCourse.findMany({ where: { cohortId }, select: { courseId: true } });
  return offerings.map((o) => o.courseId);
}

/**
 * Prisma `where` for doubts a user may read. Returns a filter that matches
 * nothing if the user has no scope (e.g. a student without a cohort).
 */
export async function visibleDoubtWhere(db: Tx, user: SessionUser): Promise<Prisma.DoubtWhereInput> {
  const NOTHING: Prisma.DoubtWhereInput = { id: { in: [] } };

  if (user.role === "TRAINER") {
    const offerings = await db.cohortCourse.findMany({
      where: { trainerId: user.id },
      select: { cohortId: true, courseId: true },
    });
    if (offerings.length === 0) return NOTHING;
    return { OR: offerings.map((o) => ({ cohortId: o.cohortId, courseId: o.courseId })) };
  }

  if (!user.cohortId) return NOTHING;
  const courseIds = await cohortCourseIds(db, user.cohortId);
  if (courseIds.length === 0) return NOTHING;
  const reached = await reachedOrders(db, user.id, courseIds);

  return {
    cohortId: user.cohortId,
    removedAt: null,
    OR: courseIds.map((courseId) => ({
      courseId,
      videoOrder: { lte: reachedOrderFor(reached, courseId) },
    })),
  };
}

/** Answers visible inside a doubt the user can already see. */
export function visibleAnswerWhere(user: SessionUser): Prisma.AnswerWhereInput {
  // Trainers keep seeing removed answers (greyed out) so moderation is auditable.
  return user.role === "TRAINER" ? {} : { removedAt: null };
}

/** True if `trainerId` teaches the offering this doubt belongs to. */
export async function trainerTeaches(db: Tx, trainerId: string, cohortId: string, courseId: string) {
  const offering = await db.cohortCourse.findUnique({
    where: { cohortId_courseId: { cohortId, courseId } },
    select: { trainerId: true },
  });
  return offering?.trainerId === trainerId;
}

/** Can a student see videos (and post doubts) on this video? */
export async function studentHasReachedVideo(
  db: Tx,
  user: SessionUser,
  video: { courseId: string; order: number },
) {
  if (user.role !== "STUDENT" || !user.cohortId) return false;
  const offering = await db.cohortCourse.findUnique({
    where: { cohortId_courseId: { cohortId: user.cohortId, courseId: video.courseId } },
  });
  if (!offering) return false;
  const reached = await reachedOrders(db, user.id, [video.courseId]);
  return video.order <= reachedOrderFor(reached, video.courseId);
}
