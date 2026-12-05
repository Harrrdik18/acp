export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function api<T = unknown>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method: init.method ?? "GET",
    credentials: "include",
    headers: init.body !== undefined ? { "content-type": "application/json" } : undefined,
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, (data as { error?: string }).error ?? res.statusText);
  return data as T;
}

export const fmtTime = (sec: number) => {
  const s = Math.max(0, Math.round(sec));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};

export const timeAgo = (iso: string) => {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const h = Math.round(mins / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.round(h / 24)}d ago`;
};

// ---- Types mirroring API responses ----
export type Role = "STUDENT" | "TRAINER";
export type Me = {
  id: string;
  name: string;
  role: Role;
  cohortId: string | null;
  cohort: { id: string; name: string } | null;
};
export type VideoItem = {
  id: string;
  order: number;
  title: string;
  url: string;
  durationSec: number;
  completed: boolean;
  locked: boolean;
};
export type CourseItem = {
  id: string;
  title: string;
  cohort: { id: string; name: string };
  trainer: { id: string; name: string };
  videos: VideoItem[];
  completedCount: number;
};
export type DoubtSummary = {
  id: string;
  courseId: string;
  videoId: string;
  videoOrder: number;
  timestampSec: number;
  title: string;
  body: string;
  status: "OPEN" | "RESOLVED";
  createdAt: string;
  removedAt: string | null;
  author: { id: string; name: string };
  course: { id: string; title: string };
  video: { id: string; title: string; order: number };
  _count: { answers: number };
};
export type AnswerItem = {
  id: string;
  body: string;
  createdAt: string;
  removedAt: string | null;
  author: { id: string; name: string; role: Role; verifiedCount: number; trustedHelper: boolean };
  verifiedBy: { id: string; name: string } | null;
  voteCount: number;
  votedByMe: boolean;
  accepted: boolean;
  verified: boolean;
};
export type DoubtDetail = DoubtSummary & { acceptedAnswerId: string | null; answers: AnswerItem[] };
export type Hotspots = {
  durationSec: number;
  bucketSec: number;
  markers: { id: string; timestampSec: number; title: string; status: string }[];
  buckets: { startSec: number; endSec: number; count: number; open: number; intensity: number; hot: boolean; doubtIds: string[] }[];
};
export type Notification = { id: string; type: string; doubtId: string; message: string; readAt: string | null; createdAt: string };
export type HelpFeed = {
  doubts: DoubtSummary[];
  stats: { answersGiven: number; accepted: number; verifiedCount: number; trustedHelper: boolean; toNextBadge: number };
};
