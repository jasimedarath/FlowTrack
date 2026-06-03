"use client";

import { BarChart3, Plus, Trash2, Users, Workflow } from "lucide-react";
import { useParams, useRouter } from "next/navigation";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { Bar, BarChart, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AppShell } from "@/components/AppShell";
import { supabase } from "@/lib/supabase";
import { roles, statuses, type MemberWithEmail, type Project, type Role, type Task, type TaskStatus, type Version } from "@/lib/types";
import { canEditTasks, canManageProject, countByStatus, statusLabel } from "@/lib/utils";

type Tab = "board" | "team";

export default function ProjectPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const projectId = params.id;
  const [project, setProject] = useState<Project | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [versions, setVersions] = useState<Version[]>([]);
  const [members, setMembers] = useState<MemberWithEmail[]>([]);
  const [role, setRole] = useState<Role>("viewer");
  const [selectedVersion, setSelectedVersion] = useState("all");
  const [tab, setTab] = useState<Tab>("board");
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<Role>("member");
  const [versionTag, setVersionTag] = useState("");
  const [versionNotes, setVersionNotes] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    load();
    async function load() {
      const { data: userData } = await supabase.auth.getUser();
      if (!userData.user) {
        router.replace("/login");
        return;
      }
      const [{ data: projectRow }, { data: taskRows }, { data: versionRows }, { data: membership }] = await Promise.all([
        supabase.from("projects").select("*").eq("id", projectId).single(),
        supabase.from("tasks").select("*").eq("project_id", projectId).order("created_at", { ascending: false }),
        supabase.from("versions").select("*").eq("project_id", projectId).order("created_at", { ascending: false }),
        supabase.from("project_members").select("*").eq("project_id", projectId).eq("user_id", userData.user.id).single()
      ]);
      setProject(projectRow as Project);
      setTasks((taskRows as Task[]) ?? []);
      setVersions((versionRows as Version[]) ?? []);
      if (membership) setRole(membership.role as Role);
      await loadMembers();
    }
  }, [projectId, router]);

  async function loadMembers() {
    const { data } = await supabase.rpc("list_project_members", { target_project_id: projectId });
    setMembers((data as MemberWithEmail[]) ?? []);
  }

  const filteredTasks = useMemo(
    () => (selectedVersion === "all" ? tasks : tasks.filter((task) => task.version_tag === selectedVersion)),
    [selectedVersion, tasks]
  );
  const chartData = useMemo(() => countByStatus(filteredTasks), [filteredTasks]);
  const editable = canEditTasks(role);
  const managerial = canManageProject(role);

  async function refreshTasks() {
    const { data } = await supabase.from("tasks").select("*").eq("project_id", projectId).order("created_at", { ascending: false });
    setTasks((data as Task[]) ?? []);
  }

  async function addTask(values: Partial<Task>) {
    const { error } = await supabase.from("tasks").insert({ ...values, project_id: projectId });
    if (error) setMessage(error.message);
    else {
      setTaskModalOpen(false);
      await refreshTasks();
    }
  }

  async function deleteTask(taskId: string) {
    const { error } = await supabase.from("tasks").delete().eq("id", taskId);
    if (error) setMessage(error.message);
    else await refreshTasks();
  }

  async function updateStatus(task: Task, status: TaskStatus) {
    if (!editable) return;
    const { error } = await supabase.from("tasks").update({ status }).eq("id", task.id);
    if (error) setMessage(error.message);
    else await refreshTasks();
  }

  async function invite(event: FormEvent) {
    event.preventDefault();
    setMessage("");
    const { error } = await supabase.rpc("invite_project_member_by_email", {
      target_project_id: projectId,
      invite_email: inviteEmail,
      invite_role: inviteRole
    });
    if (error) setMessage(error.message);
    else {
      setInviteEmail("");
      await loadMembers();
    }
  }

  async function changeRole(userId: string, nextRole: Role) {
    const { error } = await supabase.from("project_members").update({ role: nextRole }).eq("project_id", projectId).eq("user_id", userId);
    if (error) setMessage(error.message);
    else await loadMembers();
  }

  async function addVersion(event: FormEvent) {
    event.preventDefault();
    const { error } = await supabase.from("versions").insert({ project_id: projectId, tag: versionTag, notes: versionNotes });
    if (error) setMessage(error.message);
    else {
      setVersionTag("");
      setVersionNotes("");
      const { data } = await supabase.from("versions").select("*").eq("project_id", projectId).order("created_at", { ascending: false });
      setVersions((data as Version[]) ?? []);
    }
  }

  async function deleteProject() {
    const { error } = await supabase.from("projects").delete().eq("id", projectId);
    if (error) setMessage(error.message);
    else router.replace("/dashboard");
  }

  return (
    <AppShell>
      <div className="mb-6 flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
        <div>
          <h1 className="text-3xl font-semibold">{project?.name ?? "Project"}</h1>
          <p className="mt-2 max-w-3xl text-sm text-muted">{project?.description || "No description"}</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <select className="input w-44" value={selectedVersion} onChange={(event) => setSelectedVersion(event.target.value)}>
            <option value="all">All versions</option>
            {versions.map((version) => (
              <option key={version.id} value={version.tag}>
                {version.tag}
              </option>
            ))}
          </select>
          <button className="btn-ghost" onClick={() => setTab(tab === "board" ? "team" : "board")}>
            {tab === "board" ? <Users className="h-4 w-4" /> : <Workflow className="h-4 w-4" />}
            {tab === "board" ? "Team" : "Board"}
          </button>
          {editable && (
            <button className="btn-primary" onClick={() => setTaskModalOpen(true)}>
              <Plus className="h-4 w-4" />
              Add Task
            </button>
          )}
          {role === "owner" && (
            <button className="btn-ghost text-rose-200" onClick={deleteProject}>
              <Trash2 className="h-4 w-4" />
              Delete
            </button>
          )}
        </div>
      </div>

      {message && <div className="mb-4 rounded-md border border-rose-400/30 bg-rose-400/10 p-3 text-sm text-rose-100">{message}</div>}

      {tab === "board" ? (
        <>
          <section className="mb-6 grid gap-6 xl:grid-cols-2">
            <ChartCard title="Tasks Per Status" icon={<BarChart3 className="h-4 w-4" />}>
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={chartData}>
                  <XAxis dataKey="name" tick={{ fill: "#cbd5e1", fontSize: 12 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: "#94a3b8", fontSize: 12 }} axisLine={false} tickLine={false} allowDecimals={false} />
                  <Tooltip contentStyle={{ background: "#111827", border: "1px solid rgba(255,255,255,.12)", borderRadius: 8 }} />
                  <Bar dataKey="value" radius={[6, 6, 0, 0]}>
                    {chartData.map((entry) => (
                      <Cell key={entry.status} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>
            <ChartCard title="Breakdown" icon={<Workflow className="h-4 w-4" />}>
              <ResponsiveContainer width="100%" height={260}>
                <PieChart>
                  <Pie data={chartData} dataKey="value" nameKey="name" innerRadius={62} outerRadius={100} paddingAngle={3}>
                    {chartData.map((entry) => (
                      <Cell key={entry.status} fill={entry.fill} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ background: "#111827", border: "1px solid rgba(255,255,255,.12)", borderRadius: 8 }} />
                </PieChart>
              </ResponsiveContainer>
            </ChartCard>
          </section>

          <section className="grid gap-4 xl:grid-cols-4">
            {statuses.map((status) => (
              <div key={status.id} className="card min-h-96 p-4">
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="font-semibold">{status.label}</h2>
                  <span className="rounded-md px-2 py-1 text-xs" style={{ background: `${status.color}24`, color: status.color }}>
                    {filteredTasks.filter((task) => task.status === status.id).length}
                  </span>
                </div>
                <div className="space-y-3">
                  {filteredTasks
                    .filter((task) => task.status === status.id)
                    .map((task) => (
                      <article key={task.id} className="rounded-lg border border-white/10 bg-slate-950/60 p-3">
                        <div className="flex items-start justify-between gap-3">
                          <h3 className="text-sm font-semibold">{task.title}</h3>
                          {editable && (
                            <button className="text-slate-500 hover:text-rose-300" onClick={() => deleteTask(task.id)} title="Delete task">
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                        <p className="mt-2 line-clamp-3 text-xs text-muted">{task.description || "No description"}</p>
                        <div className="mt-4 flex flex-wrap gap-2 text-xs text-slate-400">
                          {task.version_tag && <span className="rounded bg-white/8 px-2 py-1">{task.version_tag}</span>}
                          {task.due_date && <span className="rounded bg-white/8 px-2 py-1">{task.due_date}</span>}
                        </div>
                        {editable && (
                          <select className="input mt-3" value={task.status} onChange={(event) => updateStatus(task, event.target.value as TaskStatus)}>
                            {statuses.map((item) => (
                              <option key={item.id} value={item.id}>
                                {statusLabel(item.id)}
                              </option>
                            ))}
                          </select>
                        )}
                      </article>
                    ))}
                </div>
              </div>
            ))}
          </section>
        </>
      ) : (
        <section className="grid gap-6 xl:grid-cols-[1fr_380px]">
          <div className="card p-5">
            <h2 className="text-lg font-semibold">Team</h2>
            <div className="mt-4 overflow-hidden rounded-lg border border-white/10">
              {members.map((member) => (
                <div key={member.user_id} className="grid gap-3 border-b border-white/10 bg-slate-950/40 p-4 last:border-0 md:grid-cols-[1fr_180px] md:items-center">
                  <div>
                    <div className="text-sm font-medium">{member.email || member.user_id}</div>
                    <div className="mt-1 text-xs text-muted">{member.user_id}</div>
                  </div>
                  <select className="input" value={member.role} disabled={!managerial || member.role === "owner"} onChange={(event) => changeRole(member.user_id, event.target.value as Role)}>
                    {roles.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-6">
            {managerial && (
              <form onSubmit={invite} className="card space-y-4 p-5">
                <h2 className="text-lg font-semibold">Invite Member</h2>
                <input className="input" type="email" placeholder="name@company.com" value={inviteEmail} onChange={(event) => setInviteEmail(event.target.value)} required />
                <select className="input" value={inviteRole} onChange={(event) => setInviteRole(event.target.value as Role)}>
                  {roles.filter((item) => item !== "owner").map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
                <button className="btn-primary w-full">Invite</button>
              </form>
            )}
            {managerial && (
              <form onSubmit={addVersion} className="card space-y-4 p-5">
                <h2 className="text-lg font-semibold">Add Version</h2>
                <input className="input" placeholder="v1.1" value={versionTag} onChange={(event) => setVersionTag(event.target.value)} required />
                <textarea className="input min-h-24" placeholder="Notes" value={versionNotes} onChange={(event) => setVersionNotes(event.target.value)} />
                <button className="btn-primary w-full">Add Version</button>
              </form>
            )}
          </div>
        </section>
      )}

      {taskModalOpen && <TaskModal members={members} versions={versions} onClose={() => setTaskModalOpen(false)} onSubmit={addTask} />}
    </AppShell>
  );
}

function ChartCard({ title, icon, children }: { title: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="card p-5">
      <div className="mb-4 flex items-center gap-2">
        <span className="text-indigo-300">{icon}</span>
        <h2 className="text-lg font-semibold">{title}</h2>
      </div>
      {children}
    </div>
  );
}

function TaskModal({
  members,
  versions,
  onClose,
  onSubmit
}: {
  members: MemberWithEmail[];
  versions: Version[];
  onClose: () => void;
  onSubmit: (values: Partial<Task>) => Promise<void>;
}) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState<TaskStatus>("pending");
  const [assigneeId, setAssigneeId] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [versionTag, setVersionTag] = useState(versions[0]?.tag ?? "");

  async function submit(event: FormEvent) {
    event.preventDefault();
    await onSubmit({
      title,
      description,
      status,
      assignee_id: assigneeId || null,
      due_date: dueDate || null,
      version_tag: versionTag || null
    });
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4">
      <form onSubmit={submit} className="card w-full max-w-xl space-y-4 p-6">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-semibold">Add task</h2>
          <button type="button" className="text-sm text-muted hover:text-white" onClick={onClose}>
            Close
          </button>
        </div>
        <input className="input" placeholder="Title" value={title} onChange={(event) => setTitle(event.target.value)} required />
        <textarea className="input min-h-28" placeholder="Description" value={description} onChange={(event) => setDescription(event.target.value)} />
        <div className="grid gap-4 sm:grid-cols-2">
          <select className="input" value={status} onChange={(event) => setStatus(event.target.value as TaskStatus)}>
            {statuses.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
          <select className="input" value={assigneeId} onChange={(event) => setAssigneeId(event.target.value)}>
            <option value="">Unassigned</option>
            {members.map((member) => (
              <option key={member.user_id} value={member.user_id}>
                {member.email || member.user_id}
              </option>
            ))}
          </select>
          <input className="input" type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} />
          <input className="input" placeholder="Version tag" value={versionTag} onChange={(event) => setVersionTag(event.target.value)} list="versions" />
          <datalist id="versions">
            {versions.map((version) => (
              <option key={version.id} value={version.tag} />
            ))}
          </datalist>
        </div>
        <button className="btn-primary w-full">Create task</button>
      </form>
    </div>
  );
}
