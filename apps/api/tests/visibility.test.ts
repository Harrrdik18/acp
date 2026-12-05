/**
 * Brief §4.3 — visibility rules, enforced at the API/data layer.
 * Every test goes through HTTP with a real session cookie, exactly like a
 * hand-crafted request would.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { app, as, prisma, request, resetDb } from "./helpers.js";
import { IDS, videoId } from "../prisma/seed.js";

beforeAll(resetDb);
afterAll(() => prisma.$disconnect());

const ids = (rows: { id: string }[]) => rows.map((r) => r.id).sort();

describe("authentication", () => {
  it("rejects requests without a session", async () => {
    await request(app).get("/api/doubts").expect(401);
  });

  it("ignores a forged/unsigned cookie", async () => {
    await request(app).get("/api/doubts").set("Cookie", "jopana_session=stu_priya").expect(401);
  });

  it("cannot impersonate another user via query or body params", async () => {
    const lakshmi = await as("stu_lakshmi");
    const res = await lakshmi.get("/api/doubts").query({ userId: "stu_priya", cohortId: IDS.cohortB }).expect(200);
    // Still Lakshmi's (very limited) view, still Cohort A only.
    expect(res.body.every((d: { cohortId: string }) => d.cohortId === IDS.cohortA)).toBe(true);
    expect(ids(res.body)).not.toContain("dbt_news2_score");
  });
});

describe("cohort isolation", () => {
  it("a Cohort A student never sees Cohort B doubts, even on the shared Vitals course", async () => {
    const priya = await as("stu_priya"); // has completed everything
    const res = await priya.get("/api/doubts").query({ courseId: IDS.vitals }).expect(200);
    expect(ids(res.body)).not.toContain("dbt_b_bp_cuff");
    expect(res.body.every((d: { cohortId: string }) => d.cohortId === IDS.cohortA)).toBe(true);
  });

  it("filtering by a shared video id still only returns own-cohort doubts", async () => {
    const priya = await as("stu_priya");
    const res = await priya.get("/api/doubts").query({ videoId: videoId(IDS.vitals, 1) }).expect(200);
    expect(ids(res.body)).toEqual(["dbt_bp_arm_level", "dbt_bp_cuff", "dbt_bp_talking"]);
  });

  it("fetching another cohort's doubt by id returns 404 (not 403 — no existence leak)", async () => {
    const priya = await as("stu_priya");
    await priya.get("/api/doubts/dbt_b_bp_cuff").expect(404);
  });

  it("cannot answer or vote on another cohort's content", async () => {
    const priya = await as("stu_priya");
    await priya.post("/api/doubts/dbt_b_bp_cuff/answers").send({ body: "sneaky" }).expect(404);
    await priya.post("/api/answers/ans_b_1/vote").expect(404);
  });

  it("Cohort B student sees only Cohort B doubts", async () => {
    const neha = await as("stu_b_neha");
    const res = await neha.get("/api/doubts").expect(200);
    expect(ids(res.body)).toEqual(["dbt_b_bp_cuff"]);
  });

  it("cannot raise a doubt on a course the cohort doesn't run", async () => {
    const neha = await as("stu_b_neha"); // Cohort B only runs Vitals
    await neha
      .post("/api/doubts")
      .send({ videoId: videoId(IDS.icu, 1), timestampSec: 10, title: "ICU question?", body: "x" })
      .expect(404);
  });
});

describe("progress gating (no spoilers)", () => {
  it("a student with no progress sees only first-video doubts", async () => {
    const lakshmi = await as("stu_lakshmi"); // 0 completed in every course
    const res = await lakshmi.get("/api/doubts").expect(200);
    expect(ids(res.body)).toEqual(["dbt_bp_arm_level", "dbt_bp_cuff", "dbt_bp_talking", "dbt_oxygen_flow"]);
  });

  it("sees doubts up to and including the video they are currently on", async () => {
    const kavya = await as("stu_kavya"); // vitals: completed 1 → can see v1 and v2, not v3
    const res = await kavya.get("/api/doubts").query({ courseId: IDS.vitals }).expect(200);
    expect(ids(res.body)).toContain("dbt_spo2_nailpolish"); // v2
    expect(ids(res.body)).not.toContain("dbt_news2_score"); // v3
  });

  it("direct fetch of a not-yet-reached doubt returns 404", async () => {
    const lakshmi = await as("stu_lakshmi");
    await lakshmi.get("/api/doubts/dbt_news2_score").expect(404);
    await lakshmi.get("/api/doubts/dbt_dressing_order").expect(404);
  });

  it("answers of a not-yet-reached doubt are also hidden (vote → 404)", async () => {
    const lakshmi = await as("stu_lakshmi");
    await lakshmi.post("/api/answers/ans_dressing_1/vote").expect(404);
  });

  it("cannot raise a doubt on a locked video", async () => {
    const lakshmi = await as("stu_lakshmi");
    await lakshmi
      .post("/api/doubts")
      .send({ videoId: videoId(IDS.vitals, 3), timestampSec: 5, title: "Peeking ahead?", body: "x" })
      .expect(404);
  });

  it("locked videos and their hotspots are not served", async () => {
    const lakshmi = await as("stu_lakshmi");
    await lakshmi.get(`/api/videos/${videoId(IDS.vitals, 2)}`).expect(404);
    await lakshmi.get(`/api/videos/${videoId(IDS.vitals, 2)}/hotspots`).expect(404);
    await lakshmi.post(`/api/videos/${videoId(IDS.vitals, 3)}/complete`).expect(404);
  });

  it("completing the current video unlocks the next video's doubts", async () => {
    const lakshmi = await as("stu_lakshmi");
    await lakshmi.get("/api/doubts/dbt_spo2_nailpolish").expect(404);
    await lakshmi.post(`/api/videos/${videoId(IDS.vitals, 1)}/complete`).expect(200);
    await lakshmi.get("/api/doubts/dbt_spo2_nailpolish").expect(200);
    await lakshmi.get("/api/doubts/dbt_news2_score").expect(404); // still v3
  });

  it("progress is per course: being ahead in one course doesn't unlock another", async () => {
    const deepak = await as("stu_deepak"); // vitals 3, wound 0
    await deepak.get("/api/doubts/dbt_news2_score").expect(200);
    await deepak.get("/api/doubts/dbt_dressing_order").expect(404);
  });
});

describe("browsing", () => {
  it("supports by-course, by-video and whole-cohort views over the same scope", async () => {
    const priya = await as("stu_priya");
    const all = (await priya.get("/api/doubts").expect(200)).body;
    const wound = (await priya.get("/api/doubts").query({ courseId: IDS.wound }).expect(200)).body;
    const v = (await priya.get("/api/doubts").query({ videoId: videoId(IDS.wound, 2) }).expect(200)).body;
    expect(all).toHaveLength(10);
    expect(ids(wound)).toEqual(["dbt_dressing_order", "dbt_ulcer_stage"]);
    expect(ids(v)).toEqual(["dbt_dressing_order"]);
  });
});

describe("trainer scope", () => {
  it("a trainer sees only doubts in the offerings they teach", async () => {
    const meera = await as(IDS.trainerMeera); // Vitals + Wound in Cohort A
    const res = await meera.get("/api/doubts").expect(200);
    const courses = new Set(res.body.map((d: { courseId: string }) => d.courseId));
    expect(courses).toEqual(new Set([IDS.vitals, IDS.wound]));
    expect(ids(res.body)).not.toContain("dbt_b_bp_cuff"); // same course, other cohort
    expect(ids(res.body)).not.toContain("dbt_oxygen_flow"); // ICU — not hers
  });

  it("a trainer teaching the same course in another cohort sees only that cohort", async () => {
    const arjun = await as(IDS.trainerArjun); // ICU in A, Vitals in B
    const res = await arjun.get("/api/doubts").query({ courseId: IDS.vitals }).expect(200);
    expect(ids(res.body)).toEqual(["dbt_b_bp_cuff"]);
  });

  it("unresolved queue lists only open doubts in the trainer's courses", async () => {
    const meera = await as(IDS.trainerMeera);
    const res = await meera.get("/api/trainer/queue").expect(200);
    expect(res.body.every((d: { status: string }) => d.status === "OPEN")).toBe(true);
    expect(ids(res.body)).not.toContain("dbt_bp_cuff"); // resolved
    expect(ids(res.body)).toContain("dbt_news2_score");
    expect(ids(res.body)).not.toContain("dbt_trach_suction"); // Arjun's
  });

  it("students cannot use trainer endpoints", async () => {
    const priya = await as("stu_priya");
    await priya.get("/api/trainer/queue").expect(403);
    await priya.post("/api/answers/ans_bp_cuff_2/verify").send({ verified: true }).expect(403);
    await priya.delete("/api/doubts/dbt_bp_talking").expect(403);
  });
});
