import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { api, timeAgo, type Notification } from "../api/client";
import { Icon, type IconName } from "./Icon";

const TYPE_ICON: Record<string, { icon: IconName; cls: string }> = {
  ANSWER_ON_MY_DOUBT: { icon: "chat", cls: "bg-sky-100 text-sky-700" },
  DOUBT_ON_COMPLETED_VIDEO: { icon: "hand", cls: "bg-amber-100 text-amber-700" },
  ANSWER_ACCEPTED: { icon: "checkCircle", cls: "bg-emerald-100 text-emerald-700" },
  ANSWER_VERIFIED: { icon: "shield", cls: "bg-brand-100 text-brand-800" },
};

/** In-app notifications, polled every 20s. */
export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { data } = useQuery({
    queryKey: ["notifications"],
    queryFn: () => api<{ items: Notification[]; unread: number }>("/notifications"),
    refetchInterval: 20_000,
  });

  // Close when clicking outside.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  const go = async (n: Notification) => {
    setOpen(false);
    if (!n.readAt) await api("/notifications/read", { method: "POST", body: { ids: [n.id] } });
    qc.invalidateQueries({ queryKey: ["notifications"] });
    navigate(`/doubts/${n.doubtId}`);
  };
  const readAll = async () => {
    await api("/notifications/read", { method: "POST", body: {} });
    qc.invalidateQueries({ queryKey: ["notifications"] });
  };

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen(!open)}
        className={`relative rounded-xl p-2 transition hover:bg-slate-100 ${open ? "bg-slate-100" : ""}`}
        aria-label="Notifications"
      >
        <Icon name="bell" className="h-5 w-5 text-slate-600" />
        {!!data?.unread && (
          <span className="absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white ring-2 ring-white">
            {data.unread}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 z-30 mt-2 w-[22rem] max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <span className="text-sm font-semibold">Notifications</span>
            <button onClick={readAll} className="text-xs font-medium text-brand-700 hover:underline">
              Mark all read
            </button>
          </div>
          <ul className="max-h-[26rem] divide-y divide-slate-100 overflow-auto">
            {data?.items.length ? (
              data.items.map((n) => {
                const t = TYPE_ICON[n.type] ?? TYPE_ICON.ANSWER_ON_MY_DOUBT;
                return (
                  <li key={n.id}>
                    <button onClick={() => go(n)} className={`flex w-full gap-3 px-4 py-3 text-left transition hover:bg-slate-50 ${n.readAt ? "" : "bg-brand-50/40"}`}>
                      <span className={`mt-0.5 rounded-lg p-1.5 ${t.cls}`}>
                        <Icon name={t.icon} className="h-4 w-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className={`block text-sm ${n.readAt ? "text-slate-600" : "font-semibold text-slate-900"}`}>{n.message}</span>
                        <span className="text-xs text-slate-400">{timeAgo(n.createdAt)}</span>
                      </span>
                      {!n.readAt && <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-brand-600" />}
                    </button>
                  </li>
                );
              })
            ) : (
              <li className="px-4 py-8 text-center text-sm text-slate-500">You're all caught up.</li>
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
