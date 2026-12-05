import type { Doubt, NotificationType } from "@prisma/client";
import { prisma, type Tx } from "../lib/prisma.js";

export async function notify(db: Tx, userId: string, type: NotificationType, doubtId: string, message: string) {
  await db.notification.create({ data: { userId, type, doubtId, message } });
}

/**
 * A peer raised a doubt on video V → notify cohort students who have already
 * completed V (they can help, and they're past the spoiler point). Excludes the author.
 */
export async function notifyNewDoubt(db: Tx, doubt: Doubt) {
  const recipients = await db.videoProgress.findMany({
    where: {
      videoId: doubt.videoId,
      completedAt: { not: null },
      studentId: { not: doubt.authorId },
      student: { cohortId: doubt.cohortId, role: "STUDENT" },
    },
    select: { studentId: true },
  });
  if (recipients.length === 0) return;
  await db.notification.createMany({
    data: recipients.map((r) => ({
      userId: r.studentId,
      type: "DOUBT_ON_COMPLETED_VIDEO" as const,
      doubtId: doubt.id,
      message: `A peer asked about a video you've completed: "${doubt.title}"`,
    })),
  });
}

export async function listNotifications(userId: string) {
  const [items, unread] = await Promise.all([
    prisma.notification.findMany({
      where: { userId, doubt: { removedAt: null } },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
    prisma.notification.count({ where: { userId, readAt: null, doubt: { removedAt: null } } }),
  ]);
  return { items, unread };
}

export async function markRead(userId: string, ids?: string[]) {
  await prisma.notification.updateMany({
    where: { userId, readAt: null, ...(ids?.length ? { id: { in: ids } } : {}) },
    data: { readAt: new Date() },
  });
}
