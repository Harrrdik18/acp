import request from "supertest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/lib/prisma.js";
import { seed } from "../prisma/seed.js";

export const app = createApp();

export async function resetDb() {
  await seed(prisma);
}

/** A supertest agent signed in as `userId` through the real session endpoint (cookie-based). */
export async function as(userId: string) {
  const agent = request.agent(app);
  await agent.post("/api/session").send({ userId }).expect(200);
  return agent;
}

export { prisma, request };
