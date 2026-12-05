# Product note — Peer Learning for Jopana Academy

## Users and their problems
- **Learners:** working nurses, caregivers and physiotherapists. They study on phones between shifts, in short sessions, often in a second language. Their doubts are *moment-specific* ("at 04:32, why that cuff size?") and practical: a real patient is waiting tomorrow. Today those doubts go unasked, or they wait days for a trainer.
- **Trainers** cover several courses and can't answer everything. They need to spend their time where it matters most: wrong answers that could harm patient care, and topics many learners find confusing.
- **The Academy** needs answers it can trust (clinical correctness) and needs learners to finish courses rather than stall.

The core build (Part A) makes peer help possible: doubts tied to a timestamp, peer answers, voting, the asker accepting an answer, and trainer verification. Doubts stay inside the cohort and are spoiler-safe. I prioritised three things:
1. **Correct visibility, enforced in the backend.**
2. **A "verified by trainer" signal that outranks popularity.** In a clinical setting, the most-upvoted answer isn't necessarily the safe one.
3. **Answers sorted so the most trustworthy one is on top.**

## Part B features, and why these two
### 1. Confusion hotspots on the video timeline
**What:** Every doubt shows as a marker on the video's scrubber. Moments where several peers got stuck form an orange heat band ("🔥 peers got stuck around 00:04"). Tapping the band jumps the video there and filters the doubts to that moment. Trainers get a heatmap for every video in their courses on their dashboard.

**Problem it solves:**
- Learners with five spare minutes see *exactly* where others struggled and the answers already given, without scrolling a feed.
- Trainers get a ranked signal of which 30-second stretch of which lesson to re-explain or re-record. That turns scattered doubts into curriculum feedback.

**Why first:** It reuses data we already collect (the timestamp) and so costs very little. It helps all three groups at once. It's what makes "doubts at a timestamp" more than a label.

### 2. "You can help": send each doubt to the peers who can answer it
**What:**
- Each student gets a **You can help** tab (with a count, plus a banner on their home page). It lists open doubts in their cohort on videos they have **completed**, so they've seen the material and nothing is a spoiler. Their own doubts, resolved ones and ones they've already answered are left out.
- Doubts with **no answer yet** come first, then the ones that have waited longest. Answering one removes it from that student's list.
- **Trusted helper badge:** after 2 answers verified by a trainer, a student's answers show a "Trusted helper" badge. The badge is earned **only through trainer verification, never through upvotes**, and it's lost if a trainer removes a verified answer. The page also shows the student's own impact: answers given, answers accepted and answers verified.
- While a learner types a doubt, the app suggests doubts already raised on the same video near the same moment (±60s), or that share keywords. This sends them to existing answers instead of creating duplicates.

**Problem it solves:**
- Peer learning fails quietly when doubts sit unanswered. Today a doubt only reaches the people who happen to scroll past it. This feed sends it to exactly the people best placed to answer: cohort peers who have finished that lesson.
- Busy professionals have little spare time, so the feed makes helping a one-minute task: open the app, see a question you can answer, answer it.
- In a clinical setting, recognition must reward **correctness, not popularity**. Tying the badge to trainer verification gives learners a trust signal when they read an answer, and gives helpers a reason to be accurate.

**Why second:** It's the most directly *peer* feature. It turns completed learners into a support network, which is the core promise of the brief. It reuses data the app already has (progress, answers, verification), so it's reliable, needs no outside service, and works fully in the demo. The visibility rules are reused too, so it can't leak another cohort's doubts.

**Ideas I considered and held back:**
- Points or leaderboards: they risk rewarding speed over correctness in a clinical setting. The badge is deliberately tied to verification instead.
- Machine translation of doubts and answers: valuable for a multilingual cohort, but it depends on a paid outside service. Clinical accuracy across languages would need trainer review.
- A chat-style AI tutor: it would take attention away from peers, and its clinical accuracy is hard to guarantee.
- Voice doubts: valuable, but they need careful speech-to-text quality for medical terms. Next on the list.

## What I'd build next
1. **Voice doubts and answers** (speech-to-text in local languages). Typing on a phone after a 12-hour shift is the real barrier.
2. **Trainer-curated "key takeaways" per video** built from verified answers, for revising before a shift.
3. **WhatsApp or push notifications and a daily digest** ("3 peers need help on videos you've finished"), built on the You can help feed.
4. **Reading in your own language:** translation of doubts and answers, with trainer review for clinical terms.
5. **Real authentication** (phone OTP), row-level security in Postgres, and analytics on time to first answer.
