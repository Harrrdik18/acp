import { Link, Navigate, NavLink, Route, Routes, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, ApiError, type Me } from "./api/client";
import { SwitchUser } from "./pages/SwitchUser";
import { Home } from "./pages/Home";
import { CohortFeed } from "./pages/CohortFeed";
import { VideoPlayer } from "./pages/VideoPlayer";
import { DoubtDetailPage } from "./pages/DoubtDetail";
import { TrainerDashboard } from "./pages/TrainerDashboard";
import { NotificationBell } from "./components/NotificationBell";
import { Help, useHelpFeed } from "./pages/Help";
import { Avatar } from "./components/ui";
import { Icon, type IconName } from "./components/Icon";

export function useMe() {
  return useQuery<Me | null>({
    queryKey: ["me"],
    queryFn: () =>
      api<Me>("/me").catch((e) => {
        if (e instanceof ApiError && e.status === 401) return null;
        throw e;
      }),
  });
}

function Logo() {
  return (
    <Link to="/" className="flex items-center gap-2">
      <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500 to-brand-800 text-sm font-bold text-white shadow-sm">
        J
      </span>
      <span className="leading-tight">
        <span className="block text-sm font-bold text-slate-900">Jopana Academy</span>
        <span className="block text-[11px] font-medium text-slate-500">Peer Learning</span>
      </span>
    </Link>
  );
}

export function App() {
  const { data: me, isLoading } = useMe();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const helpCount = useHelpFeed(me).data?.doubts.length ?? 0;

  if (isLoading)
    return (
      <div className="flex min-h-screen items-center justify-center text-slate-400">
        <span className="h-6 w-6 animate-spin rounded-full border-2 border-brand-600 border-t-transparent" />
      </div>
    );

  if (!me) {
    return (
      <Routes>
        <Route path="*" element={<SwitchUser />} />
      </Routes>
    );
  }

  const logout = async () => {
    await api("/session", { method: "DELETE" });
    qc.clear();
    navigate("/");
  };

  const tabs: { to: string; label: string; icon: IconName; end?: boolean; count?: number }[] = [
    { to: "/", label: me.role === "TRAINER" ? "Dashboard" : "My courses", icon: me.role === "TRAINER" ? "home" : "book", end: true },
    { to: "/doubts", label: me.role === "TRAINER" ? "All doubts" : "Cohort doubts", icon: "users" },
    ...(me.role === "STUDENT" ? [{ to: "/help", label: "You can help", icon: "hand" as IconName, count: helpCount }] : []),
  ];

  return (
    <div className="min-h-screen pb-20 sm:pb-8">
      <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-2.5">
          <Logo />

          <nav className="hidden items-center gap-1 sm:flex">
            {tabs.map((t) => (
              <NavLink
                key={t.to}
                to={t.to}
                end={t.end}
                className={({ isActive }) =>
                  `flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-sm font-medium transition ${
                    isActive ? "bg-brand-50 text-brand-800" : "text-slate-600 hover:bg-slate-100"
                  }`
                }
              >
                <Icon name={t.icon} />
                {t.label}
                {!!t.count && <span className="rounded-full bg-orange-500 px-1.5 text-[10px] font-bold text-white">{t.count}</span>}
              </NavLink>
            ))}
          </nav>

          <div className="flex items-center gap-1.5">
            <NotificationBell />
            <div className="ml-1 hidden items-center gap-2 border-l border-slate-200 pl-3 md:flex">
              <Avatar name={me.name} trainer={me.role === "TRAINER"} />
              <div className="leading-tight">
                <div className="max-w-40 truncate text-sm font-semibold">{me.name.replace(/\s*\(.*\)/, "")}</div>
                <button onClick={logout} className="text-[11px] font-medium text-brand-700 hover:underline">
                  switch user
                </button>
              </div>
            </div>
            <button onClick={logout} className="rounded-full p-1 md:hidden" aria-label="switch user" title="switch user">
              <Avatar name={me.name} trainer={me.role === "TRAINER"} />
            </button>
          </div>
        </div>
        <div className="border-t border-slate-100 bg-slate-50/80">
          <div className="mx-auto flex max-w-5xl items-center gap-2 px-4 py-1.5 text-xs text-slate-500">
            <span className={`chip ${me.role === "TRAINER" ? "bg-brand-700 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200"}`}>
              {me.role === "TRAINER" ? "Trainer" : "Student"}
            </span>
            <span className="truncate">{me.cohort ? me.cohort.name : "Moderating the courses you teach"}</span>
            <button onClick={logout} className="ml-auto font-medium text-brand-700 hover:underline md:hidden">
              switch user
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-5">
        <Routes>
          <Route path="/" element={me.role === "TRAINER" ? <TrainerDashboard /> : <Home me={me} />} />
          <Route path="/doubts" element={<CohortFeed me={me} />} />
          {me.role === "STUDENT" && <Route path="/help" element={<Help me={me} />} />}
          <Route path="/doubts/:id" element={<DoubtDetailPage me={me} />} />
          <Route path="/video/:id" element={<VideoPlayer me={me} />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>

      {/* Mobile bottom tab bar */}
      <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur sm:hidden">
        <div className={`grid ${tabs.length === 3 ? "grid-cols-3" : "grid-cols-2"}`}>
          {tabs.map((t) => (
            <NavLink
              key={t.to}
              to={t.to}
              end={t.end}
              className={({ isActive }) =>
                `flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium ${isActive ? "text-brand-700" : "text-slate-500"}`
              }
            >
              <span className="relative">
                <Icon name={t.icon} className="h-5 w-5" />
                {!!t.count && <span className="absolute -top-1 -right-2 rounded-full bg-orange-500 px-1 text-[9px] font-bold text-white">{t.count}</span>}
              </span>
              {t.label}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
}
