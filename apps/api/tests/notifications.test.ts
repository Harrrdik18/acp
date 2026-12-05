/** Brief §4.5 — notifications, plus Part B similar-doubt and hotspot endpoints. */
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { as, prisma, resetDb } from "./helpers.js";
import { IDS, videoId } from "../prisma/seed.js";

beforeEach(resetDb);
afterAll(() => prisma.$disconnect());

describe("notifications", () => {
  it("asker is notified when their doubt gets an answer (not when they answer themselves)", async () => {
    const priya = await as("stu_priya");
    await priya.post("/api/doubts/dbt_news2_score/answers").send({ body: "Total ≥5 or any single 3." }).expect(201);
    const rahul = await as("stu_rahul");
    const { items } = (await rahul.get("/api/notifications").expect(200)).body;
    expect(items.some((n: { type: string; doubtId: string }) => n.type === "ANSWER_ON_MY_DOUBT" && n.doubtId === "dbt_news2_score")).toBe(true);

    await rahul.post("/api/doubts/dbt_news2_score/answers").send({ body: "Adding context to my own doubt" }).expect(201);
    const count = await prisma.notification.count({ where: { userId: "stu_rahul", type: "ANSWER_ON_MY_DOUBT", doubtId: "dbt_news2_score" } });
    expect(count).toBe(1);
  });

  it("a new doubt notifies cohort peers who completed that video — only them", async () => {
    const kavya = await as("stu_kavya"); // vitals: completed v1, now on v2
    const res = await kavya
      .post("/api/doubts")
      .send({ videoId: videoId(IDS.vitals, 2), timestampSec: 5, title: "Is a reading of 94% normal?", body: "For an elderly patient." })
      .expect(201);

    const recipients = (
      await prisma.notification.findMany({ where: { doubtId: res.body.id, type: "DOUBT_ON_COMPLETED_VIDEO" } })
    ).map((n) => n.userId).sort();

    // Completed vitals v2 in Cohort A: priya(3), rahul(3), anita(3), suresh(2), fatima(2), deepak(3).
    expect(recipients).toEqual(["stu_anita", "stu_deepak", "stu_fatima", "stu_priya", "stu_rahul", "stu_suresh"]);
    expect(recipients).not.toContain("stu_kavya"); // author
    expect(recipients).not.toContain("stu_b_neha"); // completed v2, but Cohort B
    expect(recipients).not.toContain(IDS.trainerMeera);
  });

  it("mark as read", async () => {
    const priya = await as("stu_priya");
    expect((await priya.get("/api/notifications")).body.unread).toBe(2);
    await priya.post("/api/notifications/read").send({}).expect(200);
    expect((await priya.get("/api/notifications")).body.unread).toBe(0);
  });
});

describe("Part B: similar doubts and hotspots", () => {
  it("suggests nearby / keyword-matching doubts on the same video, within scope", async () => {
    const lakshmi = await as("stu_lakshmi");
    const res = await lakshmi
      .get("/api/doubts/similar")
      .query({ videoId: videoId(IDS.vitals, 1), t: 4, q: "which cuff size for thin arm" })
      .expect(200);
    expect(res.body[0].id).toBe("dbt_bp_cuff");
    expect(res.body.map((d: { id: string }) => d.id)).not.toContain("dbt_b_bp_cuff");
  });

  it("hotspots cluster doubts by timestamp and respect cohort scope", async () => {
    const priya = await as("stu_priya");
    const res = (await priya.get(`/api/videos/${videoId(IDS.vitals, 1)}/hotspots`).expect(200)).body;
    expect(res.markers).toHaveLength(3); // Cohort B's doubt on this video is excluded
    const hottest = res.buckets.reduce((a: { count: number }, b: { count: number }) => (b.count > a.count ? b : a));
    expect(hottest.count).toBeGreaterThanOrEqual(2);
    expect(hottest.hot).toBe(true);
  });
});
