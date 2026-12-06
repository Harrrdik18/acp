# Jopana Academy — Peer Learning System

Students in a cohort ask doubts pinned to a **course → video → timestamp**, answer and upvote each other, and accept the most helpful answer. Trainers verify answers and moderate. The rules about who can see what are **enforced in the API and data layer**.

- **Live app:** `<add Vercel URL>` (the API runs as a Vercel serverless function, so the first request after a quiet period can take a second or two)
- **Product note:** [PRODUCT_NOTE.md](PRODUCT_NOTE.md)
- **New to Prisma?** [docs/PRISMA_GUIDE.md](docs/PRISMA_GUIDE.md) maps every query in this project to the SQL it runs
- **Walkthrough video:** `<add link>` ([script](docs/VIDEO_SCRIPT.md))

## Quick start (local)

Requirements: Node 20+ and Docker.

```bash
npm install
npm run db:up                                   # Postgres 16 on :5433 (also creates jopana_test)
cp apps/api/.env.example apps/api/.env
cd apps/api && npx prisma migrate deploy && npm run db:seed && cd ../..
npm run dev:api                                 # http://localhost:4000
npm run dev:web                                 # http://localhost:5173  (proxies /api → :4000)
npm test                                        # 52 API integration tests against jopana_test
```

> npm 11 may block install scripts. If Prisma or esbuild complain, run `npm install-scripts approve @prisma/client @prisma/engines prisma esbuild` and then `npm rebuild`.

Open the web app and pick a user in the switcher. There are no passwords; all data is mock.

### Seed data
- **Cohort A** (the one the brief asks for) runs 3 courses with 3 videos each: Vitals Monitoring, Wound Care, ICU Care at Home.
- **10 students** at different stages. A few worth trying:

| Student | Vitals | Wound | ICU | Try it for |
|---|---|---|---|---|
| Priya Nair | 3/3 | 3/3 | 3/3 | Sees everything in Cohort A |
| Kavya Reddy | 1/3 | 1/3 | 0/3 | Asker of the resolved BP-cuff doubt |
| Imran Khan | 0/3 | 2/3 | 1/3 | Can accept an answer on the "clean inside-out?" doubt |
| Lakshmi Iyer | 0/3 | 0/3 | 0/3 | Brand new, so sees only first-video doubts |

- **2 trainers:**
  - **Meera** teaches Vitals and Wound Care in Cohort A.
  - **Arjun** teaches ICU Care in Cohort A, plus Vitals in Cohort B.
- **Cohort B** (an addition of mine) runs the *same* Vitals course with 2 students. It shows that doubts never cross cohorts, even on a shared course.
- The lesson videos are two 10-second placeholder clips bundled in `apps/web/public/videos` so they always play: *Big Buck Bunny* and *Sintel*, © Blender Foundation, [CC-BY 3.0](https://creativecommons.org/licenses/by/3.0/). In production these would be real lesson recordings from a video host or CDN.

## Architecture

```
React SPA (Vite) ──/api, cookie──► Express 5 ──► requireUser ──► services/ ──► lib/access/visibility.ts ──► Prisma ──► Postgres
  Vercel (web)        (Vercel rewrite)        Vercel (API function)                                                Neon
```

### Deployment (Vercel, from GitHub)
One repo, two Vercel projects, one Neon database:

| Project | Root directory | Framework | Notes |
|---|---|---|---|
| `jopana-api` | `apps/api` | Other | `api/index.ts` exports the Express app as a single serverless function; `apps/api/vercel.json` routes every path to it. Build: `prisma generate && prisma migrate deploy && tsx prisma/seed.ts`. |
| `jopana-web` | `apps/web` | Vite | `apps/web/vercel.json` rewrites `/api/*` to the API project, so the browser only ever talks to one origin. |

API environment variables: `DATABASE_URL` (pooled) and `DATABASE_URL_UNPOOLED` (direct, used by migrations), both injected by connecting Neon in the project's **Storage** tab, plus `SESSION_SECRET`. Every push to `master` redeploys both projects.

| Concern | Choice |
|---|---|
| Frontend | React 19, Vite, React Router, TanStack Query, Tailwind v4. Mobile-first. |
| API | Express 5, TypeScript, zod validation |
| Data | PostgreSQL with the Prisma ORM |
| Auth | User switcher → `POST /api/session` sets a signed **httpOnly JWT cookie** (`jose`). Identity is read **only** from that cookie, never from params or body. |
| Same origin | The web project rewrites `/api/*` to the API project on Vercel, and the Vite dev server proxies `/api` locally. The cookie stays first-party (`SameSite=Lax`), so no CORS setup is needed and mobile Safari doesn't block it as a third-party cookie. |
| Notifications | `Notification` rows written in the same transaction as the triggering event. The client polls every 20s. |
| Tests | Vitest + Supertest. HTTP-level tests with real cookies against a real Postgres, re-seeded per test file. |

### How visibility is enforced
1. **One choke point.** `apps/api/src/lib/access/visibility.ts` builds every Prisma `where` clause for doubts:
   - **Student:** `cohortId = mine AND removedAt IS NULL AND (courseId = C AND videoOrder ≤ reached(C))` for each course my cohort runs.
   - **Trainer:** `(cohortId, courseId) ∈ the offerings I teach`.
2. **Every read and write goes through it.** `loadVisibleDoubt()` and `loadVisibleAnswer()` guard these actions:
   - get, answer, vote, accept, verify, remove
   - similar-doubt lookups, hotspots and the "You can help" feed
3. **A guardrail in CI.** `scripts/check-access.mjs` fails the build if any file outside `services/` queries `doubt`, `answer` or `answerVote` directly.
4. **404, not 403,** for content that is out of scope, so whether it exists isn't leaked.
5. **No posting ahead.** Doubts can only be raised on videos the student has reached. Progress can only advance one video at a time (you can't complete a locked video).

**Definition of "reached":** a video with `order ≤ (highest completed order in that course) + 1`. That covers the completed videos plus the one the student is watching now, because doubts come up *while* watching. Progress is tracked separately for each course.

## Data model

```
Cohort 1─* User(STUDENT)                Course 1─* Video(order, url, durationSec)
Cohort *─* Course  via  CohortCourse(cohortId, courseId, trainerId)   ← the "offering"; trainer scope
User(STUDENT) *─* Video  via  VideoProgress(completedAt, lastPositionSec)
Doubt(cohortId, courseId, videoId, videoOrder*, timestampSec, authorId, status, acceptedAnswerId, removedAt)
Answer(doubtId, authorId, verifiedById/At, removedAt)   AnswerVote(answerId, userId) PK
Notification(userId, type, doubtId, readAt)
```
`videoOrder` is copied onto `Doubt` on purpose, so the spoiler filter is a single indexed comparison: index `(cohortId, courseId, videoOrder)`. Video order is fixed once a course is published. If lessons are ever re-ordered, `videoOrder` must be backfilled.

Full schema: [`apps/api/prisma/schema.prisma`](apps/api/prisma/schema.prisma)

## API (all under `/api`)
| Method & path | Who | Notes |
|---|---|---|
| `GET /users`, `POST /session`, `DELETE /session` | anyone | User switcher |
| `GET /me` | signed in | Current user and cohort |
| `GET /courses` | signed in | Videos come with `locked` and `completed` flags |
| `GET /videos/:id`, `POST /videos/:id/complete`, `POST /videos/:id/position` | student (trainers can read videos) | |
| `GET /doubts?courseId&videoId&status&q` | signed in | Browse by course, by video or across the whole cohort |
| `POST /doubts` | student | Video must be reached |
| `GET /doubts/:id` | signed in | Answers sorted: accepted, then verified, then votes. Each author carries `verifiedCount` and `trustedHelper`. |
| `GET /doubts/similar?videoId&t&q` | signed in | Part B |
| `POST /doubts/:id/answers` | signed in | |
| `POST /doubts/:id/accept` | asker only | Sets status to RESOLVED |
| `DELETE /doubts/:id` | trainer of that offering | Soft delete |
| `POST /answers/:id/vote` | signed in | Toggles; can't vote on your own answer |
| `POST /answers/:id/verify` | trainer of that offering | `{verified: bool}` |
| `DELETE /answers/:id` | trainer of that offering | Removing the accepted answer reopens the doubt |
| `GET /trainer/queue?courseId` | trainer | Unresolved doubts, oldest first |
| `GET /videos/:id/hotspots` | signed in | Part B |
| `GET /help` | student | Part B: open doubts on videos I have completed, unanswered first, plus my helper stats |
| `GET /notifications`, `POST /notifications/read` | signed in | |

Try enforcement yourself:
```bash
curl -c j -H 'content-type: application/json' -d '{"userId":"stu_lakshmi"}' $API/api/session
curl -b j $API/api/doubts/dbt_b_bp_cuff      # other cohort → 404
curl -b j $API/api/doubts/dbt_news2_score    # video not reached → 404
```

## Tests (`npm test`, 52 tests)
- `visibility.test.ts`:
  - forged cookie and param impersonation
  - cohort isolation on the shared course
  - 404 on direct fetch
  - no answering or voting outside scope
  - progress gating, unlocking by completing a video, progress kept per course
  - trainer scope across cohorts, and students blocked from trainer endpoints
- `accept-verify.test.ts`:
  - only the asker can accept, and the answer must belong to that doubt
  - verify and unverify only inside the trainer's scope
  - verified answers rank above higher-voted ones
  - vote toggling and the no-self-vote rule
  - removing the accepted answer reopens the doubt; removed content is hidden from students
- `notifications.test.ts`:
  - the asker is notified of an answer, but not of their own
  - a new doubt notifies exactly the cohort peers who completed that video
  - mark as read
  - similar doubts and hotspots
- `help.test.ts` (Part B):
  - the feed only includes completed videos (not the current one), and leaves out my own doubts, resolved ones and ones I have answered
  - empty for a brand-new student, never crosses cohorts, unanswered first, students only
  - the Trusted helper badge comes from trainer verification only (not votes) and is lost when a verified answer is removed

## Key decisions and trade-offs
- **Filtering in the app layer instead of Postgres row-level security.** One audited module plus a CI guard plus HTTP tests is easier to reason about and to demo in 48 hours. Row-level security would be the next layer of defence in depth.
- **Courses are shared across cohorts, and trainers are assigned per cohort-course offering.** This models the "same course, another cohort" case from the brief directly.
- **Soft delete for moderation.** Trainers still see removed items, greyed out, for audit. Students never do.
- **Polling instead of WebSockets or SSE** for notifications. It's simple and robust on free hosting. SSE would be the upgrade.
- **The seed resets on every API deploy** (preview deploys share the same Neon database), which keeps the demo predictable. Don't do this in production.
- **Helper recognition is tied to trainer verification, not votes.** In a clinical setting popularity is not correctness. The threshold (2 verified answers) is one constant, `TRUSTED_HELPER_THRESHOLD` in `services/help.ts`.
- **Accepting an answer is final for now.** The asker can switch to a different answer, but there is no un-accept.

## Not done / next
- Real auth (OTP by phone, which suits this audience) instead of the switcher.
- Voice doubts (speech-to-text) for learners who'd rather speak than type.
- Push or WhatsApp notifications, plus a daily digest.
- Postgres row-level security as defence in depth, and pagination on lists.
- Frontend component tests. Today's tests cover the API, where the rules live.
