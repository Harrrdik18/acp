/**
 * Mock seed data (no real patient, provider or Jopana data).
 *
 * Required by the brief: 1 cohort × 3 courses × 3 videos, 10 students at
 * different stages, 2 trainers. We also add a tiny second cohort ("Cohort B")
 * that runs the SAME Vitals course, purely to demonstrate and test that
 * doubts never cross cohorts.
 *
 * IDs are fixed so tests, curl examples and the README can reference them.
 * The seed is idempotent: it wipes and recreates everything.
 */
import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { fileURLToPath } from "node:url";

// Placeholder lessons, bundled with the web app (apps/web/public/videos) so they
// always play and are served same-origin. Both are 10s clips © Blender Foundation, CC-BY 3.0.
const BBB = "/videos/lesson-bbb.mp4";
const SINTEL = "/videos/lesson-sintel.mp4";
const LEN = 10;

export const IDS = {
  cohortA: "cohort_a",
  cohortB: "cohort_b",
  vitals: "course_vitals",
  wound: "course_wound",
  icu: "course_icu",
  trainerMeera: "trn_meera", // teaches Vitals + Wound Care in Cohort A
  trainerArjun: "trn_arjun", // teaches ICU Care in Cohort A, and Vitals in Cohort B
};

const courses = [
  {
    id: IDS.vitals,
    title: "Vitals Monitoring",
    videos: [
      { title: "Measuring Blood Pressure Correctly", url: BBB, durationSec: LEN },
      { title: "Pulse, SpO₂ and Respiratory Rate", url: SINTEL, durationSec: LEN },
      { title: "Recognising Warning Signs (NEWS2)", url: BBB, durationSec: LEN },
    ],
  },
  {
    id: IDS.wound,
    title: "Wound Care",
    videos: [
      { title: "Hand Hygiene and Aseptic Technique", url: SINTEL, durationSec: LEN },
      { title: "Cleaning and Dressing a Wound", url: BBB, durationSec: LEN },
      { title: "Pressure Ulcer Staging", url: SINTEL, durationSec: LEN },
    ],
  },
  {
    id: IDS.icu,
    title: "ICU Care at Home",
    videos: [
      { title: "Oxygen Therapy Basics", url: BBB, durationSec: LEN },
      { title: "Suctioning a Tracheostomy", url: SINTEL, durationSec: LEN },
      { title: "Feeding Tube Care", url: BBB, durationSec: LEN },
    ],
  },
];

export const videoId = (courseId: string, order: number) => `${courseId}_v${order}`;

/** Students in Cohort A and how many videos each has completed per course [vitals, wound, icu]. */
const studentsA: { id: string; name: string; done: [number, number, number] }[] = [
  { id: "stu_priya", name: "Priya Nair", done: [3, 3, 3] },
  { id: "stu_rahul", name: "Rahul Verma", done: [3, 2, 1] },
  { id: "stu_anita", name: "Anita Das", done: [3, 1, 0] },
  { id: "stu_suresh", name: "Suresh Kumar", done: [2, 3, 2] },
  { id: "stu_fatima", name: "Fatima Shaikh", done: [2, 2, 2] },
  { id: "stu_joseph", name: "Joseph Thomas", done: [1, 0, 3] },
  { id: "stu_kavya", name: "Kavya Reddy", done: [1, 1, 0] },
  { id: "stu_imran", name: "Imran Khan", done: [0, 2, 1] },
  { id: "stu_lakshmi", name: "Lakshmi Iyer", done: [0, 0, 0] },
  { id: "stu_deepak", name: "Deepak Patil", done: [3, 0, 0] },
];

const studentsB = [
  { id: "stu_b_neha", name: "Neha Gupta (Cohort B)", done: 3 },
  { id: "stu_b_vikram", name: "Vikram Singh (Cohort B)", done: 1 },
];

type DoubtSeed = {
  id: string;
  cohort: string;
  author: string;
  course: string;
  order: number;
  t: number;
  title: string;
  body: string;
  answers?: { id: string; author: string; body: string; votes?: string[]; verifiedBy?: string; accepted?: boolean }[];
};

const doubts: DoubtSeed[] = [
  {
    id: "dbt_bp_cuff",
    cohort: IDS.cohortA,
    author: "stu_kavya",
    course: IDS.vitals,
    order: 1,
    t: 4,
    title: "How do I choose the right BP cuff size?",
    body: "At 0:04 she says the cuff size matters. My patient has very thin arms — what happens if the cuff is too big?",
    answers: [
      {
        id: "ans_bp_cuff_1",
        author: "stu_priya",
        body: "The bladder should cover about 80% of the arm's circumference. A cuff that's too big reads falsely LOW; too small reads falsely HIGH. Use a paediatric/small-adult cuff for thin arms.",
        votes: ["stu_rahul", "stu_anita", "stu_deepak"],
        verifiedBy: IDS.trainerMeera,
        accepted: true,
      },
      {
        id: "ans_bp_cuff_2",
        author: "stu_rahul",
        body: "There's a range marked on the inside of the cuff — the arrow should fall inside it when wrapped.",
        votes: ["stu_kavya"],
      },
    ],
  },
  {
    id: "dbt_bp_arm_level",
    cohort: IDS.cohortA,
    author: "stu_joseph",
    course: IDS.vitals,
    order: 1,
    t: 5,
    title: "Does the arm need to be at heart level?",
    body: "Patient is bedridden and can't sit up. Is it OK to measure lying down with the arm by their side?",
    answers: [
      {
        id: "ans_arm_1",
        author: "stu_suresh",
        body: "Lying down is fine but support the arm so the cuff is level with the heart (a pillow under the arm). Note the position in the chart.",
        votes: ["stu_joseph"],
      },
    ],
  },
  {
    id: "dbt_bp_talking",
    cohort: IDS.cohortA,
    author: "stu_fatima",
    course: IDS.vitals,
    order: 1,
    t: 5,
    title: "Patient keeps talking during BP — does it matter?",
    body: "Elderly patient chats the whole time I take BP. Should I ask them to stop?",
  },
  {
    id: "dbt_spo2_nailpolish",
    cohort: IDS.cohortA,
    author: "stu_fatima",
    course: IDS.vitals,
    order: 2,
    t: 8,
    title: "SpO₂ reading low with nail polish?",
    body: "Reading was 89% but the patient looked fine and had dark nail polish. Could that be the reason?",
    answers: [
      {
        id: "ans_spo2_1",
        author: "stu_deepak",
        body: "Yes — dark polish and cold fingers can both give low readings. Try the earlobe or remove polish from one finger and recheck.",
        votes: ["stu_fatima", "stu_suresh"],
      },
    ],
  },
  {
    id: "dbt_news2_score",
    cohort: IDS.cohortA,
    author: "stu_rahul",
    course: IDS.vitals,
    order: 3,
    t: 6,
    title: "When exactly should I escalate a NEWS2 score?",
    body: "Is it a total of 5, or any single parameter scoring 3? The video went quickly here.",
  },
  {
    id: "dbt_dressing_order",
    cohort: IDS.cohortA,
    author: "stu_imran",
    course: IDS.wound,
    order: 2,
    t: 6,
    title: "Clean from inside out or outside in?",
    body: "Which direction should I clean a surgical wound?",
    answers: [
      {
        id: "ans_dressing_1",
        author: "stu_suresh",
        body: "Inside out — from the cleanest area (the incision) outward, one swab per stroke, so you don't drag bacteria into the wound.",
        votes: ["stu_imran", "stu_rahul"],
        verifiedBy: IDS.trainerMeera,
      },
      {
        id: "ans_dressing_2",
        author: "stu_rahul",
        body: "I think outside in so the dirt stays outside?",
      },
    ],
  },
  {
    id: "dbt_ulcer_stage",
    cohort: IDS.cohortA,
    author: "stu_suresh",
    course: IDS.wound,
    order: 3,
    t: 7,
    title: "Stage 2 vs stage 3 pressure ulcer?",
    body: "How do I tell the difference at home without special tools?",
  },
  {
    id: "dbt_oxygen_flow",
    cohort: IDS.cohortA,
    author: "stu_joseph",
    course: IDS.icu,
    order: 1,
    t: 5,
    title: "Nasal cannula max flow rate?",
    body: "Above what flow should we switch from nasal cannula to a mask?",
    answers: [
      {
        id: "ans_oxygen_1",
        author: "stu_priya",
        body: "Nasal cannula is usually 1–4 L/min (some say up to 6). Above that it dries the nose and adds little — move to a mask as per the doctor's order.",
        votes: ["stu_joseph", "stu_fatima"],
        verifiedBy: IDS.trainerArjun, // Priya now has 2 verified answers → "Trusted helper"
      },
    ],
  },
  {
    id: "dbt_trach_suction",
    cohort: IDS.cohortA,
    author: "stu_suresh",
    course: IDS.icu,
    order: 2,
    t: 8,
    title: "How long can each suction pass last?",
    body: "The video mentions a time limit but I missed it.",
  },
  {
    id: "dbt_feeding_position",
    cohort: IDS.cohortA,
    author: "stu_joseph",
    course: IDS.icu,
    order: 3,
    t: 4,
    title: "How long should the patient stay upright after a feed?",
    body: "Family keeps lying the patient flat right after feeding.",
  },
  // Cohort B — same Vitals course, must NEVER be visible to Cohort A.
  {
    id: "dbt_b_bp_cuff",
    cohort: IDS.cohortB,
    author: "stu_b_vikram",
    course: IDS.vitals,
    order: 1,
    t: 3,
    title: "[Cohort B] Manual vs digital BP machine?",
    body: "Which is more reliable for home visits?",
    answers: [
      { id: "ans_b_1", author: "stu_b_neha", body: "Manual is the gold standard, but a validated digital one is fine for home use." },
    ],
  },
];

export async function seed(prisma: PrismaClient) {
  // Wipe in dependency order.
  await prisma.$transaction([
    prisma.notification.deleteMany(),
    prisma.answerVote.deleteMany(),
    prisma.doubt.updateMany({ data: { acceptedAnswerId: null } }),
    prisma.answer.deleteMany(),
    prisma.doubt.deleteMany(),
    prisma.videoProgress.deleteMany(),
    prisma.cohortCourse.deleteMany(),
    prisma.video.deleteMany(),
    prisma.course.deleteMany(),
    prisma.user.deleteMany(),
    prisma.cohort.deleteMany(),
  ]);

  await prisma.cohort.createMany({
    data: [
      { id: IDS.cohortA, name: "Home Care Nursing — Dec 2026 (Cohort A)", startDate: new Date("2026-11-16") },
      { id: IDS.cohortB, name: "Isolation demo — Cohort B", startDate: new Date("2026-11-23") },
    ],
  });

  for (const c of courses) {
    await prisma.course.create({ data: { id: c.id, title: c.title } });
    await prisma.video.createMany({
      data: c.videos.map((v, i) => ({ id: videoId(c.id, i + 1), courseId: c.id, order: i + 1, ...v })),
    });
  }

  await prisma.user.createMany({
    data: [
      { id: IDS.trainerMeera, name: "Meera Joshi (Trainer)", role: "TRAINER" },
      { id: IDS.trainerArjun, name: "Arjun Menon (Trainer)", role: "TRAINER" },
      ...studentsA.map((s) => ({ id: s.id, name: s.name, role: "STUDENT" as const, cohortId: IDS.cohortA })),
      ...studentsB.map((s) => ({ id: s.id, name: s.name, role: "STUDENT" as const, cohortId: IDS.cohortB })),
    ],
  });

  await prisma.cohortCourse.createMany({
    data: [
      { cohortId: IDS.cohortA, courseId: IDS.vitals, trainerId: IDS.trainerMeera },
      { cohortId: IDS.cohortA, courseId: IDS.wound, trainerId: IDS.trainerMeera },
      { cohortId: IDS.cohortA, courseId: IDS.icu, trainerId: IDS.trainerArjun },
      { cohortId: IDS.cohortB, courseId: IDS.vitals, trainerId: IDS.trainerArjun },
    ],
  });

  const courseOrder = [IDS.vitals, IDS.wound, IDS.icu];
  const progress: { studentId: string; videoId: string; completedAt: Date; lastPositionSec: number }[] = [];
  const day = (n: number) => new Date(Date.UTC(2026, 10, 16 + n));
  for (const s of studentsA) {
    s.done.forEach((count, ci) => {
      for (let o = 1; o <= count; o++) {
        const c = courses[ci];
        progress.push({
          studentId: s.id,
          videoId: videoId(courseOrder[ci], o),
          completedAt: day(o + ci),
          lastPositionSec: c.videos[o - 1].durationSec,
        });
      }
    });
  }
  for (const s of studentsB) {
    for (let o = 1; o <= s.done; o++) {
      progress.push({ studentId: s.id, videoId: videoId(IDS.vitals, o), completedAt: day(o), lastPositionSec: 0 });
    }
  }
  await prisma.videoProgress.createMany({ data: progress });

  let minute = 0;
  for (const d of doubts) {
    const createdAt = new Date(Date.UTC(2026, 11, 3, 9, minute++ * 7));
    await prisma.doubt.create({
      data: {
        id: d.id,
        cohortId: d.cohort,
        courseId: d.course,
        videoId: videoId(d.course, d.order),
        videoOrder: d.order,
        timestampSec: d.t,
        authorId: d.author,
        title: d.title,
        body: d.body,
        createdAt,
      },
    });
    for (const [i, a] of (d.answers ?? []).entries()) {
      await prisma.answer.create({
        data: {
          id: a.id,
          doubtId: d.id,
          authorId: a.author,
          body: a.body,
          createdAt: new Date(createdAt.getTime() + (i + 1) * 3600_000),
          verifiedById: a.verifiedBy ?? null,
          verifiedAt: a.verifiedBy ? new Date(createdAt.getTime() + 6 * 3600_000) : null,
        },
      });
      if (a.votes?.length) {
        await prisma.answerVote.createMany({ data: a.votes.map((userId) => ({ answerId: a.id, userId })) });
      }
      if (a.accepted) {
        await prisma.doubt.update({ where: { id: d.id }, data: { acceptedAnswerId: a.id, status: "RESOLVED" } });
      }
    }
  }

  // A few unread notifications so the bell isn't empty on first login.
  await prisma.notification.createMany({
    data: [
      { userId: "stu_kavya", type: "ANSWER_ON_MY_DOUBT", doubtId: "dbt_bp_cuff", message: 'New answer on "How do I choose the right BP cuff size?"' },
      { userId: "stu_priya", type: "ANSWER_VERIFIED", doubtId: "dbt_bp_cuff", message: 'A trainer verified your answer on "How do I choose the right BP cuff size?"' },
      { userId: "stu_priya", type: "DOUBT_ON_COMPLETED_VIDEO", doubtId: "dbt_trach_suction", message: 'A peer asked about a video you\'ve completed: "How long can each suction pass last?"' },
    ],
  });
}

// Run directly: `tsx prisma/seed.ts`
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const prisma = new PrismaClient();
  seed(prisma)
    .then(() => console.log("Seeded mock data."))
    .catch((e) => {
      console.error(e);
      process.exit(1);
    })
    .finally(() => prisma.$disconnect());
}
