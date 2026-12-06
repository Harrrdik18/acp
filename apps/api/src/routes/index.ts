import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { notFound } from "../lib/errors.js";
import { signSession, SESSION_COOKIE } from "../lib/session.js";
import { me, requireStudent, requireTrainer, requireUser } from "../middleware/auth.js";
import { createDoubt, getDoubt, listDoubts, similarDoubts, videoHotspots } from "../services/doubts.js";
import { acceptAnswer, createAnswer, setVerified, toggleVote } from "../services/answers.js";
import { removeAnswer, removeDoubt, trainerQueue } from "../services/moderation.js";
import { listNotifications, markRead } from "../services/notifications.js";
import { completeVideo, getVideo, listCourses, savePosition } from "../services/progress.js";
import { helpFeed } from "../services/help.js";

export const router = Router();

const id = z.string().min(1).max(64);

// ---------- session (user switcher) ----------

/** Public: the evaluator picks who to act as. Mock data only. */
router.get("/users", async (_req, res) => {
  const users = await prisma.user.findMany({
    select: { id: true, name: true, role: true, cohort: { select: { name: true } } },
    orderBy: [{ role: "desc" }, { name: "asc" }],
  });
  res.json(users);
});

router.post("/session", async (req, res) => {
  const { userId } = z.object({ userId: id }).parse(req.body);
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw notFound("User not found");
  res.cookie(SESSION_COOKIE, await signSession(user.id), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 7 * 24 * 3600 * 1000,
  });
  res.json({ ok: true });
});

router.delete("/session", (_req, res) => {
  res.clearCookie(SESSION_COOKIE);
  res.json({ ok: true });
});

// Everything below requires a signed-in user.
router.use(requireUser);

router.get("/me", async (req, res) => {
  const u = me(req);
  const cohort = u.cohortId ? await prisma.cohort.findUnique({ where: { id: u.cohortId } }) : null;
  res.json({ ...u, cohort });
});

// ---------- courses & progress ----------

router.get("/courses", async (req, res) => res.json(await listCourses(me(req))));

router.get("/videos/:id", async (req, res) => res.json(await getVideo(me(req), id.parse(req.params.id))));

router.post("/videos/:id/complete", requireStudent, async (req, res) =>
  res.json(await completeVideo(me(req), id.parse(req.params.id))),
);

router.post("/videos/:id/position", requireStudent, async (req, res) => {
  const { positionSec } = z.object({ positionSec: z.number().min(0) }).parse(req.body);
  await savePosition(me(req), id.parse(req.params.id), positionSec);
  res.json({ ok: true });
});

router.get("/videos/:id/hotspots", async (req, res) =>
  res.json(await videoHotspots(me(req), id.parse(req.params.id))),
);

// ---------- doubts ----------

router.get("/doubts", async (req, res) => {
  const filters = z
    .object({
      courseId: id.optional(),
      videoId: id.optional(),
      status: z.enum(["OPEN", "RESOLVED"]).optional(),
      q: z.string().max(100).optional(),
    })
    .parse(req.query);
  res.json(await listDoubts(me(req), filters));
});

router.get("/doubts/similar", async (req, res) => {
  const p = z
    .object({ videoId: id, t: z.coerce.number().min(0), q: z.string().max(300).optional() })
    .parse(req.query);
  res.json(await similarDoubts(me(req), { videoId: p.videoId, timestampSec: p.t, q: p.q }));
});

router.post("/doubts", requireStudent, async (req, res) => {
  const input = z
    .object({
      videoId: id,
      timestampSec: z.number().min(0),
      title: z.string().trim().min(5).max(160),
      body: z.string().trim().min(1).max(4000),
    })
    .parse(req.body);
  res.status(201).json(await createDoubt(me(req), input));
});

router.get("/doubts/:id", async (req, res) => res.json(await getDoubt(me(req), id.parse(req.params.id))));

router.post("/doubts/:id/answers", async (req, res) => {
  const { body } = z.object({ body: z.string().trim().min(1).max(4000) }).parse(req.body);
  res.status(201).json(await createAnswer(me(req), id.parse(req.params.id), body));
});

router.post("/doubts/:id/accept", requireStudent, async (req, res) => {
  const { answerId } = z.object({ answerId: id }).parse(req.body);
  res.json(await acceptAnswer(me(req), id.parse(req.params.id), answerId));
});

router.delete("/doubts/:id", requireTrainer, async (req, res) =>
  res.json(await removeDoubt(me(req), id.parse(req.params.id))),
);

// ---------- answers ----------

router.post("/answers/:id/vote", async (req, res) => res.json(await toggleVote(me(req), id.parse(req.params.id))));

router.post("/answers/:id/verify", requireTrainer, async (req, res) => {
  const { verified } = z.object({ verified: z.boolean().default(true) }).parse(req.body ?? {});
  res.json(await setVerified(me(req), id.parse(req.params.id), verified));
});

router.delete("/answers/:id", requireTrainer, async (req, res) =>
  res.json(await removeAnswer(me(req), id.parse(req.params.id))),
);

// ---------- trainer ----------

router.get("/trainer/queue", requireTrainer, async (req, res) => {
  const courseId = id.optional().parse(req.query.courseId);
  res.json(await trainerQueue(me(req), courseId));
});

// ---------- "You can help" feed (Part B) ----------

router.get("/help", requireStudent, async (req, res) => res.json(await helpFeed(me(req))));

// ---------- notifications ----------

router.get("/notifications", async (req, res) => res.json(await listNotifications(me(req).id)));

router.post("/notifications/read", async (req, res) => {
  const { ids } = z.object({ ids: z.array(id).optional() }).parse(req.body ?? {});
  await markRead(me(req).id, ids);
  res.json({ ok: true });
});
