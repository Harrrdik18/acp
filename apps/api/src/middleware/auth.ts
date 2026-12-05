import type { NextFunction, Request, Response } from "express";
import { prisma } from "../lib/prisma.js";
import { readSession, SESSION_COOKIE } from "../lib/session.js";
import { forbidden, unauthorized } from "../lib/errors.js";
import type { SessionUser } from "../lib/access/visibility.js";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: SessionUser & { name: string };
    }
  }
}

/** Identity comes ONLY from the signed cookie, never from params or body. */
export async function requireUser(req: Request, _res: Response, next: NextFunction) {
  const userId = await readSession(req.cookies?.[SESSION_COOKIE]);
  if (!userId) return next(unauthorized());
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, role: true, cohortId: true, name: true },
  });
  if (!user) return next(unauthorized());
  req.user = user;
  next();
}

export function requireTrainer(req: Request, _res: Response, next: NextFunction) {
  if (req.user?.role !== "TRAINER") return next(forbidden("Trainers only"));
  next();
}

export function requireStudent(req: Request, _res: Response, next: NextFunction) {
  if (req.user?.role !== "STUDENT") return next(forbidden("Students only"));
  next();
}

/** Narrow helper for route handlers. */
export function me(req: Request) {
  if (!req.user) throw unauthorized();
  return req.user;
}
