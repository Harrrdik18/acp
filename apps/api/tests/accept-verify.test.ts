/** Brief §4.2 and §4.4 — answers, votes, accept, verify and moderation. */
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { as, prisma, resetDb } from "./helpers.js";
import { IDS } from "../prisma/seed.js";

beforeEach(resetDb);
afterAll(() => prisma.$disconnect());

describe("accept flow", () => {
  it("only the student who asked can accept; the doubt becomes RESOLVED", async () => {
    const rahul = await as("stu_rahul"); // not the author of dbt_dressing_order
    await rahul.post("/api/doubts/dbt_dressing_order/accept").send({ answerId: "ans_dressing_1" }).expect(403);

    const imran = await as("stu_imran"); // author
    await imran.post("/api/doubts/dbt_dressing_order/accept").send({ answerId: "ans_dressing_1" }).expect(200);

    const doubt = (await imran.get("/api/doubts/dbt_dressing_order").expect(200)).body;
    expect(doubt.status).toBe("RESOLVED");
    expect(doubt.acceptedAnswerId).toBe("ans_dressing_1");
    expect(doubt.answers[0].id).toBe("ans_dressing_1"); // accepted floats to top
    expect(doubt.answers[0].accepted).toBe(true);
  });

  it("cannot accept an answer that belongs to a different doubt", async () => {
    const imran = await as("stu_imran");
    await imran.post("/api/doubts/dbt_dressing_order/accept").send({ answerId: "ans_bp_cuff_2" }).expect(404);
  });

  it("trainers cannot accept on a student's behalf", async () => {
    const meera = await as(IDS.trainerMeera);
    await meera.post("/api/doubts/dbt_dressing_order/accept").send({ answerId: "ans_dressing_1" }).expect(403);
  });

  it("the answer author is notified when their answer is accepted", async () => {
    const imran = await as("stu_imran");
    await imran.post("/api/doubts/dbt_dressing_order/accept").send({ answerId: "ans_dressing_1" }).expect(200);
    const n = await prisma.notification.findFirst({ where: { userId: "stu_suresh", type: "ANSWER_ACCEPTED" } });
    expect(n?.doubtId).toBe("dbt_dressing_order");
  });
});

describe("verify flow", () => {
  it("a trainer can verify an answer in a course they teach", async () => {
    const meera = await as(IDS.trainerMeera);
    await meera.post("/api/answers/ans_spo2_1/verify").send({ verified: true }).expect(200);
    const a = await prisma.answer.findUniqueOrThrow({ where: { id: "ans_spo2_1" } });
    expect(a.verifiedById).toBe(IDS.trainerMeera);
    const n = await prisma.notification.findFirst({ where: { userId: "stu_deepak", type: "ANSWER_VERIFIED" } });
    expect(n).not.toBeNull();
  });

  it("a trainer cannot verify in a course they don't teach (404, out of scope)", async () => {
    const meera = await as(IDS.trainerMeera);
    await meera.post("/api/answers/ans_oxygen_1/verify").send({ verified: true }).expect(404); // ICU
    await meera.post("/api/answers/ans_b_1/verify").send({ verified: true }).expect(404); // Vitals, Cohort B
  });

  it("verification can be withdrawn", async () => {
    const meera = await as(IDS.trainerMeera);
    await meera.post("/api/answers/ans_bp_cuff_1/verify").send({ verified: false }).expect(200);
    const a = await prisma.answer.findUniqueOrThrow({ where: { id: "ans_bp_cuff_1" } });
    expect(a.verifiedAt).toBeNull();
  });

  it("verified answers rank above higher-voted unverified ones", async () => {
    const imran = await as("stu_imran");
    const meera = await as(IDS.trainerMeera);
    await meera.post("/api/answers/ans_dressing_1/verify").send({ verified: false }).expect(200);
    // Give the wrong answer more votes than the right one.
    for (const u of ["stu_priya", "stu_fatima", "stu_anita"]) await (await as(u)).post("/api/answers/ans_dressing_2/vote").expect(200);
    let doubt = (await imran.get("/api/doubts/dbt_dressing_order")).body;
    expect(doubt.answers[0].id).toBe("ans_dressing_2");
    await meera.post("/api/answers/ans_dressing_1/verify").send({ verified: true }).expect(200);
    doubt = (await imran.get("/api/doubts/dbt_dressing_order")).body;
    expect(doubt.answers[0].id).toBe("ans_dressing_1");
  });
});

describe("votes", () => {
  it("toggle: one vote per user per answer", async () => {
    const anita = await as("stu_anita");
    const first = (await anita.post("/api/answers/ans_bp_cuff_2/vote").expect(200)).body;
    expect(first).toEqual({ voted: true, voteCount: 2 });
    const second = (await anita.post("/api/answers/ans_bp_cuff_2/vote").expect(200)).body;
    expect(second).toEqual({ voted: false, voteCount: 1 });
  });

  it("cannot upvote your own answer", async () => {
    const priya = await as("stu_priya");
    await priya.post("/api/answers/ans_bp_cuff_1/vote").expect(400);
  });
});

describe("moderation", () => {
  it("removing an accepted answer reopens the doubt and hides it from students", async () => {
    const meera = await as(IDS.trainerMeera);
    await meera.delete("/api/answers/ans_bp_cuff_1").expect(200);

    const kavya = await as("stu_kavya");
    const doubt = (await kavya.get("/api/doubts/dbt_bp_cuff").expect(200)).body;
    expect(doubt.status).toBe("OPEN");
    expect(doubt.answers.map((a: { id: string }) => a.id)).toEqual(["ans_bp_cuff_2"]);

    // Trainer still sees it (greyed out) for audit.
    const forTrainer = (await meera.get("/api/doubts/dbt_bp_cuff").expect(200)).body;
    expect(forTrainer.answers.find((a: { id: string }) => a.id === "ans_bp_cuff_1").removedAt).not.toBeNull();
  });

  it("removed doubts disappear for students (list and direct fetch)", async () => {
    const meera = await as(IDS.trainerMeera);
    await meera.delete("/api/doubts/dbt_bp_talking").expect(200);
    const priya = await as("stu_priya");
    await priya.get("/api/doubts/dbt_bp_talking").expect(404);
    const list = (await priya.get("/api/doubts").expect(200)).body;
    expect(list.map((d: { id: string }) => d.id)).not.toContain("dbt_bp_talking");
  });

  it("a trainer cannot remove content outside their courses", async () => {
    const meera = await as(IDS.trainerMeera);
    await meera.delete("/api/doubts/dbt_trach_suction").expect(404); // ICU, Arjun's
    await meera.delete("/api/answers/ans_b_1").expect(404); // Cohort B
  });
});
