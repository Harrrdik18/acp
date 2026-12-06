/** Part B — "You can help" feed and the Trusted helper badge. */
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { as, prisma, resetDb } from "./helpers.js";
import { IDS, videoId } from "../prisma/seed.js";

beforeEach(resetDb);
afterAll(() => prisma.$disconnect());

type Feed = { doubts: { id: string; cohortId: string; authorId?: string; author: { id: string }; status: string; _count: { answers: number } }[]; stats: Record<string, number | boolean> };
const ids = (f: Feed) => f.doubts.map((d) => d.id).sort();

describe("You can help feed", () => {
  it("lists open doubts on videos I've completed, excluding mine, resolved ones and ones I've answered", async () => {
    const priya = await as("stu_priya"); // completed everything
    const feed: Feed = (await priya.get("/api/help").expect(200)).body;
    expect(ids(feed)).toEqual(
      ["dbt_bp_arm_level", "dbt_bp_talking", "dbt_feeding_position", "dbt_news2_score", "dbt_spo2_nailpolish", "dbt_trach_suction", "dbt_ulcer_stage", "dbt_dressing_order"].sort(),
    );
    expect(ids(feed)).not.toContain("dbt_bp_cuff"); // resolved
    expect(ids(feed)).not.toContain("dbt_oxygen_flow"); // Priya already answered it
    expect(feed.doubts.every((d) => d.status === "OPEN")).toBe(true);
  });

  it("only includes COMPLETED videos — not the one I'm currently on", async () => {
    const kavya = await as("stu_kavya"); // vitals: completed v1, currently on v2
    const feed: Feed = (await kavya.get("/api/help").expect(200)).body;
    expect(ids(feed)).toContain("dbt_bp_arm_level"); // v1, completed
    expect(ids(feed)).not.toContain("dbt_spo2_nailpolish"); // v2, reached but not completed
    expect(ids(feed)).not.toContain("dbt_bp_cuff"); // her own (and resolved)
  });

  it("is empty for a student who hasn't completed anything", async () => {
    const lakshmi = await as("stu_lakshmi");
    const feed: Feed = (await lakshmi.get("/api/help").expect(200)).body;
    expect(feed.doubts).toEqual([]);
  });

  it("never crosses cohorts, even on the shared course", async () => {
    const neha = await as("stu_b_neha"); // Cohort B, completed all of Vitals
    const feed: Feed = (await neha.get("/api/help").expect(200)).body;
    expect(feed.doubts.every((d) => d.cohortId === IDS.cohortB)).toBe(true);
    expect(ids(feed)).not.toContain("dbt_news2_score");
  });

  it("puts doubts with no answers first", async () => {
    const priya = await as("stu_priya");
    const feed: Feed = (await priya.get("/api/help").expect(200)).body;
    const counts = feed.doubts.map((d) => d._count.answers > 0);
    expect(counts).toEqual([...counts].sort((a, b) => Number(a) - Number(b)));
  });

  it("a doubt leaves my feed once I answer it", async () => {
    const priya = await as("stu_priya");
    await priya.post("/api/doubts/dbt_news2_score/answers").send({ body: "Escalate at total ≥5 or any single 3." }).expect(201);
    const feed: Feed = (await priya.get("/api/help").expect(200)).body;
    expect(ids(feed)).not.toContain("dbt_news2_score");
  });

  it("a new peer doubt on a video I've completed appears in my feed", async () => {
    const kavya = await as("stu_kavya");
    const created = (
      await kavya
        .post("/api/doubts")
        .send({ videoId: videoId(IDS.vitals, 2), timestampSec: 5, title: "Is 94% SpO2 normal for elderly?", body: "Asking for a home visit." })
        .expect(201)
    ).body;
    const priya = await as("stu_priya");
    const feed: Feed = (await priya.get("/api/help").expect(200)).body;
    const mine = feed.doubts.find((d) => d.id === created.id);
    expect(mine?._count.answers).toBe(0);
    // Unanswered doubts come first; among them the longest-waiting first, so the new one ends that group.
    const unanswered = feed.doubts.filter((d) => d._count.answers === 0);
    expect(unanswered.at(-1)?.id).toBe(created.id);
  });

  it("is for students only", async () => {
    const meera = await as(IDS.trainerMeera);
    await meera.get("/api/help").expect(403);
  });
});

describe("Trusted helper badge (trainer-verified answers, not votes)", () => {
  it("my stats count answers, accepted answers and verified answers", async () => {
    const priya = await as("stu_priya");
    const { stats }: Feed = (await priya.get("/api/help").expect(200)).body;
    expect(stats).toMatchObject({ answersGiven: 2, accepted: 1, verifiedCount: 2, trustedHelper: true, toNextBadge: 0 });
  });

  it("answer authors carry their badge in the doubt thread", async () => {
    const kavya = await as("stu_kavya");
    const doubt = (await kavya.get("/api/doubts/dbt_bp_cuff").expect(200)).body;
    const priyaAns = doubt.answers.find((a: { id: string }) => a.id === "ans_bp_cuff_1");
    const rahulAns = doubt.answers.find((a: { id: string }) => a.id === "ans_bp_cuff_2");
    expect(priyaAns.author).toMatchObject({ trustedHelper: true, verifiedCount: 2 });
    expect(rahulAns.author).toMatchObject({ trustedHelper: false, verifiedCount: 0 });
  });

  it("is earned through verification and lost if a verified answer is removed", async () => {
    const meera = await as(IDS.trainerMeera);
    const deepak = await as("stu_deepak");
    expect((await deepak.get("/api/help")).body.stats.trustedHelper).toBe(false);

    await meera.post("/api/answers/ans_spo2_1/verify").send({ verified: true }).expect(200);
    expect((await deepak.get("/api/help")).body.stats).toMatchObject({ verifiedCount: 1, toNextBadge: 1 });

    // Priya loses the badge when one of her verified answers is removed.
    await meera.delete("/api/answers/ans_bp_cuff_1").expect(200);
    const priya = await as("stu_priya");
    expect((await priya.get("/api/help")).body.stats).toMatchObject({ verifiedCount: 1, trustedHelper: false });
  });

  it("upvotes alone never earn the badge", async () => {
    for (const u of ["stu_priya", "stu_anita", "stu_fatima", "stu_deepak"]) await (await as(u)).post("/api/answers/ans_dressing_2/vote");
    const rahul = await as("stu_rahul");
    expect((await rahul.get("/api/help")).body.stats.trustedHelper).toBe(false);
  });
});
