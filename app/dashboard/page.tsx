"use client";

import { FolderKanban, Plus, CheckCircle2, Clock3 } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { AppShell } from "@/components/AppShell";
import { supabase } from "@/lib/supabase";
import type { Project, Task } from "@/lib/types";
import { countByStatus } from "@/lib/utils";

export default function DashboardPage() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      const { data: userData } = await supabase.auth.getUser();
      if (!userData.user) return;
      const [{ data: projectRows }, { data: taskRows }] = await Promise.all([
        supabase.from("projects").select("*").order("created_at", { ascending: false }),
        supabase.from("tasks").select("*").order("created_at", { ascending: false })
      ]);
      setProjects((projectRows as Project[]) ?? []);
      setTasks((taskRows as Task[]) ?? []);
      setLoading(false);
    }
    load();
  }, []);

  const chartData = useMemo(() => countByStatus(tasks), [tasks]);
  const doneCount = tasks.filter((task) => task.status === "done").length;
  const delayedCount = tasks.filter((task) => task.status === "delayed").length;

  return (
    <AppShell>
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-3xl font-semibold text-white">Dashboard</h1>
          <p className="mt-2 text-sm text-muted">All projects, task health, and delivery flow.</p>
        </div>
        <Link href="/projects/new" className="btn-primary">
          <Plus className="h-4 w-4" />
          New Project
        </Link>
      </div>

      <section className="grid gap-4 md:grid-cols-3">
        <Metric title="Projects" value={projects.length} icon={<FolderKanban className="h-5 w-5" />} />
        <Metric title="Done Tasks" value={doneCount} icon={<CheckCircle2 className="h-5 w-5" />} />
        <Metric title="Delayed Tasks" value={delayedCount} icon={<Clock3 className="h-5 w-5" />} />
      </section>

      <section className="mt-6 grid gap-6 xl:grid-cols-[1fr_380px]">
        <div className="card p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-semibold">Projects</h2>
            {loading && <span className="text-sm text-muted">Loading</span>}
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            {projects.map((project) => {
              const projectTasks = tasks.filter((task) => task.project_id === project.id);
              const completed = projectTasks.filter((task) => task.status === "done").length;
              return (
                <Link key={project.id} href={`/projects/${project.id}`} className="rounded-lg border border-white/10 bg-slate-950/50 p-4 transition hover:border-indigo-400/60 hover:bg-slate-950">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="font-semibold text-white">{project.name}</h3>
                      <p className="mt-2 line-clamp-2 text-sm text-muted">{project.description || "No description"}</p>
                    </div>
                    <span className="rounded-md bg-indigo-500/15 px-2 py-1 text-xs text-indigo-200">{project.version || "unversioned"}</span>
                  </div>
                  <div className="mt-5 h-2 rounded-full bg-white/10">
                    <div
                      className="h-2 rounded-full bg-gradient-to-r from-indigo-500 to-violet-500"
                      style={{ width: `${projectTasks.length ? (completed / projectTasks.length) * 100 : 0}%` }}
                    />
                  </div>
                  <div className="mt-3 text-xs text-muted">
                    {completed}/{projectTasks.length} tasks complete
                  </div>
                </Link>
              );
            })}
          </div>
        </div>

        <div className="card p-5">
          <h2 className="text-lg font-semibold">Global Breakdown</h2>
          <div className="mt-4 h-72">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={chartData} dataKey="value" nameKey="name" innerRadius={68} outerRadius={104} paddingAngle={3}>
                  {chartData.map((item) => (
                    <Cell key={item.status} fill={item.fill} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ background: "#111827", border: "1px solid rgba(255,255,255,.12)", borderRadius: 8 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {chartData.map((item) => (
              <div key={item.status} className="flex items-center gap-2 text-sm text-slate-300">
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: item.fill }} />
                {item.name}: {item.value}
              </div>
            ))}
          </div>
        </div>
      </section>
    </AppShell>
  );
}

function Metric({ title, value, icon }: { title: string; value: number; icon: React.ReactNode }) {
  return (
    <div className="card p-5">
      <div className="flex items-center justify-between">
        <span className="text-sm text-muted">{title}</span>
        <span className="text-indigo-300">{icon}</span>
      </div>
      <div className="mt-4 text-3xl font-semibold">{value}</div>
    </div>
  );
}
