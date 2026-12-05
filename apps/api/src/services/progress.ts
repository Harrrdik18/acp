import { prisma } from "../lib/prisma.js";
import { badRequest, notFound } from "../lib/errors.js";
import {
  reachedOrderFor,
  reachedOrders,
  type SessionUser,
  studentHasReachedVideo,
} from "../lib/access/visibility.js";

/** Courses the user can work with: a student's cohort courses, or a trainer's offerings. */
export async function listCourses(user: SessionUser) {
  const offerings = await prisma.cohortCourse.findMany({
    where: user.role === "TRAINER" ? { trainerId: user.id } : { cohortId: user.cohortId ?? "__none__" },
    include: {
      course: { include: { videos: { orderBy: { order: "asc" } } } },
      cohort: { select: { id: true, name: true } },
      trainer: { select: { id: true, name: true } },
    },
  });

  const reached = user.role === "STUDENT" ? await reachedOrders(prisma, user.id) : new Map<string, number>();
  const completedSet =
    user.role === "STUDENT"
      ? new Set(
          (
            await prisma.videoProgress.findMany({
              where: { studentId: user.id, completedAt: { not: null } },
              select: { videoId: true },
            })
          ).map((p) => p.videoId),
        )
      : new Set<string>();

  return offerings.map((o) => {
    const limit = user.role === "STUDENT" ? reachedOrderFor(reached, o.courseId) : Infinity;
    const videos = o.course.videos.map((v) => ({
      id: v.id,
      order: v.order,
      title: v.title,
      url: v.url,
      durationSec: v.durationSec,
      completed: completedSet.has(v.id),
      locked: v.order > limit,
    }));
    return {
      id: o.course.id,
      title: o.course.title,
      cohort: o.cohort,
      trainer: o.trainer,
      videos,
      completedCount: videos.filter((v) => v.completed).length,
    };
  });
}

export async function getVideo(user: SessionUser, videoId: string) {
  const video = await prisma.video.findUnique({ where: { id: videoId }, include: { course: true } });
  if (!video) throw notFound("Video not found");
  if (user.role === "STUDENT") {
    if (!(await studentHasReachedVideo(prisma, user, video))) throw notFound("Video not found");
  } else {
    const teaches = await prisma.cohortCourse.findFirst({ where: { trainerId: user.id, courseId: video.courseId } });
    if (!teaches) throw notFound("Video not found");
  }
  const progress =
    user.role === "STUDENT"
      ? await prisma.videoProgress.findUnique({ where: { studentId_videoId: { studentId: user.id, videoId } } })
      : null;
  return { ...video, completed: !!progress?.completedAt, lastPositionSec: progress?.lastPositionSec ?? 0 };
}

/** Mark a video complete. Only the current (reached) video can be completed — no skipping ahead. */
export async function completeVideo(user: SessionUser, videoId: string) {
  if (user.role !== "STUDENT") throw badRequest("Only students track progress");
  const video = await prisma.video.findUnique({ where: { id: videoId } });
  if (!video || !(await studentHasReachedVideo(prisma, user, video))) throw notFound("Video not found");
  return prisma.videoProgress.upsert({
    where: { studentId_videoId: { studentId: user.id, videoId } },
    create: { studentId: user.id, videoId, completedAt: new Date(), lastPositionSec: video.durationSec },
    update: { completedAt: new Date() },
  });
}

export async function savePosition(user: SessionUser, videoId: string, positionSec: number) {
  if (user.role !== "STUDENT") return;
  const video = await prisma.video.findUnique({ where: { id: videoId } });
  if (!video || !(await studentHasReachedVideo(prisma, user, video))) throw notFound("Video not found");
  await prisma.videoProgress.upsert({
    where: { studentId_videoId: { studentId: user.id, videoId } },
    create: { studentId: user.id, videoId, lastPositionSec: Math.round(positionSec) },
    update: { lastPositionSec: Math.round(positionSec) },
  });
}
