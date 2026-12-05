import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { api } from "../api/client";
import { Avatar } from "../components/ui";
import { Icon } from "../components/Icon";

type U = { id: string; name: string; role: "STUDENT" | "TRAINER"; cohort: { name: string } | null };

/** Evaluator-friendly user switcher (mock data only — no passwords). */
export function SwitchUser() {
  const { data: users = [], isLoading } = useQuery({ queryKey: ["users"], queryFn: () => api<U[]>("/users") });
  const qc = useQueryClient();
  const navigate = useNavigate();

  const pick = async (id: string) => {
    await api("/session", { method: "POST", body: { userId: id } });
    qc.clear();
    navigate("/");
    await qc.invalidateQueries({ queryKey: ["me"] });
  };

  const isB = (u: U) => !!u.cohort?.name.includes("Cohort B");
  const groups: { label: string; hint: string; list: U[] }[] = [
    { label: "Trainers", hint: "Verify answers and moderate their own courses", list: users.filter((u) => u.role === "TRAINER") },
    { label: "Cohort A students", hint: "At different stages of each course, so each sees a different set of doubts", list: users.filter((u) => u.role === "STUDENT" && !isB(u)) },
    { label: "Cohort B — isolation demo", hint: "Same Vitals course, different cohort: never sees Cohort A", list: users.filter(isB) },
  ];

  return (
    <div className="min-h-screen bg-gradient-to-b from-brand-50 via-slate-50 to-slate-50">
      <div className="mx-auto max-w-3xl px-5 py-10">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-500 to-brand-800 text-lg font-bold text-white shadow">
            J
          </span>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Jopana Academy · Peer Learning</h1>
            <p className="text-sm text-slate-600">Ask, answer and learn together, pinned to the exact moment in a lesson.</p>
          </div>
        </div>

        <div className="mt-6 rounded-2xl border border-brand-100 bg-white/70 p-3 text-sm text-slate-600">
          <strong className="text-slate-800">Pick who to act as.</strong> This is mock data with no passwords. What you can see depends on the cohort and how far each student has got.
        </div>

        {isLoading && <p className="mt-8 text-slate-400">Loading users…</p>}

        {groups.map((g) => (
          <section key={g.label} className="mt-8">
            <h2 className="label">{g.label}</h2>
            <p className="mb-3 text-xs text-slate-500">{g.hint}</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {g.list.map((u) => (
                <button key={u.id} onClick={() => pick(u.id)} className="card card-hover group flex items-center gap-3 !p-3 text-left">
                  <Avatar name={u.name} size="lg" trainer={u.role === "TRAINER"} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-semibold">{u.name.replace(/\s*\(.*\)/, "")}</div>
                    <div className="font-mono text-[11px] text-slate-400">{u.id}</div>
                  </div>
                  <Icon name="chevron" className="h-4 w-4 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-brand-600" />
                </button>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
