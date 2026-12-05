import { prisma, type Tx } from "../lib/prisma.js";
import { badRequest, forbidden, notFound } from "../lib/errors.js";
import { type SessionUser, trainerTeaches, visibleAnswerWhere } from "../lib/access/visibility.js";
import { loadVisibleDoubt } from "./doubts.js";
import { notify } from "./notifications.js";

/** Load an answer whose doubt the user may see, or throw 404. */
export async function loadVisibleAnswer(db: Tx, user: SessionUser, answerId: string) {
  const answer = await db.answer.findFirst({ where: { id: answerId, ...visibleAnswerWhere(user) } });
  if (!answer) throw notFound("Answer not found");
  const doubt = await loadVisibleDoubt(db, user, answer.doubtId); // throws 404 if out of scope
  return { answer, doubt };
}

export async function createAnswer(user: SessionUser, doubtId: string, body: string) {
  return prisma.$transaction(async (tx) => {
    const doubt = await loadVisibleDoubt(tx, user, doubtId);
    if (doubt.removedAt) throw notFound("Doubt not found");
    const answer = await tx.answer.create({
      data: { doubtId, authorId: user.id, body: body.trim() },
    });
    if (doubt.authorId !== user.id) {
      await notify(tx, doubt.authorId, "ANSWER_ON_MY_DOUBT", doubt.id, `New answer on "${doubt.title}"`);
    }
    return answer;
  });
}

/** Toggle an upvote. Returns the new state. One vote per user per answer (DB-enforced). */
export async function toggleVote(user: SessionUser, answerId: string) {
  return prisma.$transaction(async (tx) => {
    const { answer } = await loadVisibleAnswer(tx, user, answerId);
    if (answer.removedAt) throw notFound("Answer not found");
    if (answer.authorId === user.id) throw badRequest("You can't upvote your own answer");

    const key = { answerId_userId: { answerId, userId: user.id } };
    const existing = await tx.answerVote.findUnique({ where: key });
    if (existing) await tx.answerVote.delete({ where: key });
    else await tx.answerVote.create({ data: { answerId, userId: user.id } });

    const voteCount = await tx.answerVote.count({ where: { answerId } });
    return { voted: !existing, voteCount };
  });
}

/** Only the student who asked may accept; marks the doubt resolved. */
export async function acceptAnswer(user: SessionUser, doubtId: string, answerId: string) {
  return prisma.$transaction(async (tx) => {
    const doubt = await loadVisibleDoubt(tx, user, doubtId);
    if (doubt.authorId !== user.id) throw forbidden("Only the person who asked can accept an answer");
    const answer = await tx.answer.findFirst({ where: { id: answerId, doubtId, removedAt: null } });
    if (!answer) throw notFound("Answer not found");

    const updated = await tx.doubt.update({
      where: { id: doubtId },
      data: { acceptedAnswerId: answerId, status: "RESOLVED" },
    });
    if (answer.authorId !== user.id) {
      await notify(tx, answer.authorId, "ANSWER_ACCEPTED", doubtId, `Your answer was accepted on "${doubt.title}"`);
    }
    return updated;
  });
}

/** Trainer verifies (or un-verifies) an answer in a course they teach. */
export async function setVerified(user: SessionUser, answerId: string, verified: boolean) {
  if (user.role !== "TRAINER") throw forbidden("Trainers only");
  return prisma.$transaction(async (tx) => {
    const { answer, doubt } = await loadVisibleAnswer(tx, user, answerId);
    // loadVisibleAnswer already scopes trainers to their offerings; double-check explicitly.
    if (!(await trainerTeaches(tx, user.id, doubt.cohortId, doubt.courseId))) throw notFound("Answer not found");
    if (answer.removedAt) throw badRequest("Removed answers can't be verified");

    const updated = await tx.answer.update({
      where: { id: answerId },
      data: verified ? { verifiedById: user.id, verifiedAt: new Date() } : { verifiedById: null, verifiedAt: null },
    });
    if (verified && !answer.verifiedAt) {
      await notify(tx, answer.authorId, "ANSWER_VERIFIED", doubt.id, `A trainer verified your answer on "${doubt.title}"`);
    }
    return updated;
  });
}
