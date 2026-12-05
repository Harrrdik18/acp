import { prisma } from "../lib/prisma.js";
import { forbidden, notFound } from "../lib/errors.js";
import { type SessionUser, trainerTeaches } from "../lib/access/visibility.js";
import { listDoubts, loadVisibleDoubt } from "./doubts.js";
import { loadVisibleAnswer } from "./answers.js";

function assertTrainer(user: SessionUser) {
  if (user.role !== "TRAINER") throw forbidden("Trainers only");
}

/** Unresolved doubts across all offerings the trainer teaches (oldest first: they've waited longest). */
export async function trainerQueue(user: SessionUser, courseId?: string) {
  assertTrainer(user);
  const doubts = await listDoubts(user, { status: "OPEN", courseId });
  return doubts.filter((d) => !d.removedAt).sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
}

/** Soft-delete a doubt. Kept in the DB for audit; hidden from students. */
export async function removeDoubt(user: SessionUser, doubtId: string) {
  assertTrainer(user);
  return prisma.$transaction(async (tx) => {
    const doubt = await loadVisibleDoubt(tx, user, doubtId);
    if (!(await trainerTeaches(tx, user.id, doubt.cohortId, doubt.courseId))) throw notFound("Doubt not found");
    return tx.doubt.update({ where: { id: doubtId }, data: { removedAt: new Date(), removedById: user.id } });
  });
}

/** Soft-delete an answer. If it was the accepted answer, the doubt reopens. */
export async function removeAnswer(user: SessionUser, answerId: string) {
  assertTrainer(user);
  return prisma.$transaction(async (tx) => {
    const { answer, doubt } = await loadVisibleAnswer(tx, user, answerId);
    if (!(await trainerTeaches(tx, user.id, doubt.cohortId, doubt.courseId))) throw notFound("Answer not found");
    if (doubt.acceptedAnswerId === answer.id) {
      await tx.doubt.update({ where: { id: doubt.id }, data: { acceptedAnswerId: null, status: "OPEN" } });
    }
    return tx.answer.update({
      where: { id: answerId },
      data: { removedAt: new Date(), removedById: user.id, verifiedAt: null, verifiedById: null },
    });
  });
}
