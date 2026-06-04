"use client";

import { BarChart3, ChevronDown, ChevronUp, Edit3, Plus, Save, Settings, Trash2, Users, Workflow } from "lucide-react";
import { useParams, useRouter } from "next/navigation";
import { ChangeEvent, DragEvent, FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { Bar, BarChart, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AppShell } from "@/components/AppShell";
import { supabase } from "@/lib/supabase";
import {
  roles,
  type MemberWithEmail,
  type Project,
  type ProjectStatus,
  type ProjectTaskType,
  type ProjectTaskField,
  type Role,
  type Task,
  type TaskComment,
  type TaskStatus,
  type Version
} from "@/lib/types";
import { canEditTasks, canManageProject, countByStatus, statusLabel, taskTypeColor, taskTypeLabel } from "@/lib/utils";

type Tab = "board" | "team" | "settings";

export default function ProjectPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const projectId = params.id;
  const [project, setProject] = useState<Project | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [versions, setVersions] = useState<Version[]>([]);
  const [members, setMembers] = useState<MemberWithEmail[]>([]);
  const [projectStatuses, setProjectStatuses] = useState<ProjectStatus[]>([]);
  const [taskTypes, setTaskTypes] = useState<ProjectTaskType[]>([]);
  const [taskFields, setTaskFields] = useState<ProjectTaskField[]>([]);
  const [role, setRole] = useState<Role>("viewer");
  const [selectedVersion, setSelectedVersion] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [tab, setTab] = useState<Tab>("board");
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [comments, setComments] = useState<TaskComment[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");

  const loadMembers = useCallback(async () => {
    const { data } = await supabase.rpc("list_project_members", { target_project_id: projectId });
    setMembers((data as MemberWithEmail[]) ?? []);
  }, [projectId]);

  const loadProject = useCallback(async () => {
    setLoading(true);
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) {
      router.replace("/login");
      return;
    }

    const [{ data: projectRow }, { data: taskRows }, { data: versionRows }, { data: statusRows }, { data: typeRows }, { data: fieldRows }, { data: membership }] =
      await Promise.all([
        supabase.from("projects").select("*").eq("id", projectId).single(),
        supabase.from("tasks").select("*").eq("project_id", projectId).order("created_at", { ascending: false }),
        supabase.from("versions").select("*").eq("project_id", projectId).order("created_at", { ascending: false }),
        supabase.from("project_statuses").select("*").eq("project_id", projectId).order("position", { ascending: true }),
        supabase.from("project_task_types").select("*").eq("project_id", projectId).order("position", { ascending: true }),
        supabase.from("project_task_fields").select("*").eq("project_id", projectId).order("position", { ascending: true }),
        supabase.from("project_members").select("*").eq("project_id", projectId).eq("user_id", userData.user.id).single()
      ]);

    const fetchedTasks = (taskRows as Task[]) ?? [];
    setProject(projectRow as Project);
    setTasks(fetchedTasks);
    setVersions((versionRows as Version[]) ?? []);
    setProjectStatuses((statusRows as ProjectStatus[]) ?? []);
    setTaskTypes((typeRows as ProjectTaskType[]) ?? []);
    setTaskFields((fieldRows as ProjectTaskField[]) ?? []);
    if (membership) setRole(membership.role as Role);

    const taskIds = fetchedTasks.map((task) => task.id);
    if (taskIds.length > 0) {
      const { data: commentRows } = await supabase.from("comments").select("*").in("task_id", taskIds);
      setComments((commentRows as TaskComment[]) ?? []);
    } else {
      setComments([]);
    }

    await loadMembers();
    setLoading(false);
  }, [loadMembers, projectId, router]);

  useEffect(() => {
    loadProject();
  }, [loadProject]);

  const filteredTasks = useMemo(() => {
    let filtered = selectedVersion === "all" ? tasks : tasks.filter((task) => task.version_tag === selectedVersion);
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter((task) =>
        task.task_key?.toLowerCase().includes(query) ||
        task.title.toLowerCase().includes(query) ||
        task.description?.toLowerCase().includes(query)
      );
    }
    return filtered;
  }, [selectedVersion, tasks, searchQuery]);
  const chartData = useMemo(() => countByStatus(filteredTasks, projectStatuses), [filteredTasks, projectStatuses]);
  const editable = canEditTasks(role);
  const managerial = canManageProject(role);

  async function refreshTasks() {
    const { data } = await supabase.from("tasks").select("*").eq("project_id", projectId).order("created_at", { ascending: false });
    const refreshedTasks = (data as Task[]) ?? [];
    setTasks(refreshedTasks);
    if (refreshedTasks.length > 0) {
      const taskIds = refreshedTasks.map((task) => task.id);
      const { data: commentRows } = await supabase.from("comments").select("*").in("task_id", taskIds);
      setComments((commentRows as TaskComment[]) ?? []);
    } else {
      setComments([]);
    }
  }

  async function saveTask(values: Partial<Task>, taskId?: string) {
    if (taskId) {
      const { error } = await supabase.from("tasks").update(values).eq("id", taskId);
      if (error) {
        setMessage(error.message);
        return;
      }
      setTaskModalOpen(false);
      setSelectedTask(null);
      await refreshTasks();
      return;
    }

    const { error } = await supabase.from("tasks").insert({ ...values, project_id: projectId });
    if (error) {
      setMessage(error.message);
    } else {
      setTaskModalOpen(false);
      setSelectedTask(null);
      await refreshTasks();
    }
  }

  async function addComment(taskId: string, content: string) {
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) {
      setMessage("Please sign in to add comments.");
      return;
    }
    const { error } = await supabase.from("comments").insert({
      task_id: taskId,
      author_email: userData.user.email ?? "Unknown",
      content
    });
    if (error) {
      setMessage(error.message);
    } else {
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

  async function reorderStatuses(statusKeys: string[]) {
    const statusesByKey = Object.fromEntries(projectStatuses.map((status) => [status.key, status]));
    await Promise.all(
      statusKeys.map((key, index) => {
        const status = statusesByKey[key];
        if (!status) return Promise.resolve(null);
        return supabase.from("project_statuses").update({ position: (index + 1) * 10 }).eq("id", status.id);
      })
    );
    setProjectStatuses((current) =>
      [...current]
        .map((status) => ({
          ...status,
          position: statusKeys.indexOf(status.key) !== -1 ? (statusKeys.indexOf(status.key) + 1) * 10 : status.position
        }))
        .sort((a, b) => a.position - b.position)
    );
  }

  async function deleteProject() {
    const { error } = await supabase.from("projects").delete().eq("id", projectId);
    if (error) setMessage(error.message);
    else router.replace("/dashboard");
  }

  if (loading) {
    return (
      <AppShell>
        <div className="grid min-h-[60vh] place-items-center">
          <div className="text-center">
            <div className="mx-auto h-10 w-10 animate-spin rounded-full border-2 border-indigo-400 border-t-transparent" />
            <p className="mt-4 text-sm text-muted">Loading project data</p>
          </div>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="mb-6 flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
        <div>
          <h1 className="text-3xl font-semibold">{project?.name ?? "Project"}</h1>
          <p className="mt-2 max-w-3xl text-sm text-muted">{project?.description || "No description"}</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <input
            type="text"
            className="input flex-1 min-w-64"
            placeholder="Search by ID, title, or description..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          <select className="input w-44" value={selectedVersion} onChange={(event) => setSelectedVersion(event.target.value)}>
            <option value="all">All versions</option>
            {versions.map((version) => (
              <option key={version.id} value={version.tag}>
                {version.tag}
              </option>
            ))}
          </select>
          <TabButton active={tab === "board"} onClick={() => setTab("board")} icon={<Workflow className="h-4 w-4" />} label="Board" />
          <TabButton active={tab === "team"} onClick={() => setTab("team")} icon={<Users className="h-4 w-4" />} label="Team" />
          {managerial && <TabButton active={tab === "settings"} onClick={() => setTab("settings")} icon={<Settings className="h-4 w-4" />} label="Settings" />}
          {managerial && (
            <button type="button" className="btn-ghost" onClick={() => setTab("settings")}>
              <Settings className="h-4 w-4" />
              Edit Project
            </button>
          )}
          {editable && (
            <button
              className="btn-primary"
              onClick={() => {
                setSelectedTask(null);
                setTaskModalOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              Add Task
            </button>
          )}
        </div>
      </div>

      {message && <div className="mb-4 rounded-md border border-rose-400/30 bg-rose-400/10 p-3 text-sm text-rose-100">{message}</div>}

      {tab === "board" && (
        <BoardView
          projectId={projectId}
          chartData={chartData}
          editable={editable}
          managerial={managerial}
          filteredTasks={filteredTasks}
          statuses={projectStatuses}
          taskTypes={taskTypes}
          members={members}
          comments={comments}
          onDeleteTask={deleteTask}
          onUpdateStatus={updateStatus}
          onEditTask={(task) => {
            setSelectedTask(task);
            setTaskModalOpen(true);
          }}
          onTaskClick={(task) => router.push(`/projects/${projectId}/tasks/${task.id}`)}
          onCommentSubmit={addComment}
          onStatusReorder={reorderStatuses}
        />
      )}

      {tab === "team" && <TeamView managerial={managerial} members={members} projectId={projectId} onMessage={setMessage} onReloadMembers={loadMembers} />}

      {tab === "settings" && project && (
        <SettingsView
          project={project}
          versions={versions}
          statuses={projectStatuses}
          taskTypes={taskTypes}
          taskFields={taskFields}
          canDelete={role === "owner"}
          onDeleteProject={deleteProject}
          onMessage={setMessage}
          onReload={loadProject}
        />
      )}

      {taskModalOpen && (
        <TaskModal
          members={members}
          versions={versions}
          statuses={projectStatuses}
          taskTypes={taskTypes}
          taskFields={taskFields}
          task={selectedTask}
          onClose={() => {
            setTaskModalOpen(false);
            setSelectedTask(null);
          }}
          onSubmit={saveTask}
        />
      )}
    </AppShell>
  );
}

function TabButton({ active, icon, label, onClick }: { active: boolean; icon: React.ReactNode; label: string; onClick: () => void }) {
  return (
    <button className={active ? "btn-primary" : "btn-ghost"} onClick={onClick}>
      {icon}
      {label}
    </button>
  );
}

function BoardView({
  projectId,
  chartData,
  editable,
  managerial,
  filteredTasks,
  statuses,
  taskTypes,
  members,
  comments,
  onDeleteTask,
  onUpdateStatus,
  onEditTask,
  onTaskClick,
  onCommentSubmit,
  onStatusReorder
}: {
  projectId: string;
  chartData: ReturnType<typeof countByStatus>;
  editable: boolean;
  managerial: boolean;
  filteredTasks: Task[];
  statuses: ProjectStatus[];
  taskTypes: ProjectTaskType[];
  members: MemberWithEmail[];
  comments: TaskComment[];
  onDeleteTask: (taskId: string) => Promise<void>;
  onUpdateStatus: (task: Task, status: TaskStatus) => Promise<void>;
  onEditTask: (task: Task) => void;
  onTaskClick: (task: Task) => void;
  onCommentSubmit: (taskId: string, content: string) => Promise<void>;
  onStatusReorder?: (orderedStatusKeys: string[]) => Promise<void>;
}) {
  const [collapsedTasks, setCollapsedTasks] = useState<Record<string, boolean>>({});
  const [statusOrder, setStatusOrder] = useState<string[]>(statuses.map((status) => status.key));
  const [taskOrder, setTaskOrder] = useState<Record<string, string[]>>({});
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [dragType, setDragType] = useState<"status" | "task" | null>(null);
  const [dragSourceKey, setDragSourceKey] = useState<string | null>(null);
  const [dragTargetKey, setDragTargetKey] = useState<string | null>(null);

  useEffect(() => {
    setStatusOrder(statuses.map((status) => status.key));
  }, [statuses]);

  useEffect(() => {
    setTaskOrder((current) => {
      const next = { ...current };
      statuses.forEach((status) => {
        const ids = filteredTasks.filter((task) => task.status === status.key).map((task) => task.id);
        if (!next[status.key]) {
          next[status.key] = ids;
        } else {
          const preserved = next[status.key].filter((id) => ids.includes(id));
          next[status.key] = [...preserved, ...ids.filter((id) => !preserved.includes(id))];
        }
      });
      return next;
    });
  }, [filteredTasks, statuses]);

  const isTaskCollapsed = (taskId: string) => collapsedTasks[taskId] ?? true;

  const toggleTaskCollapse = (taskId: string) => {
    setCollapsedTasks((prev) => ({ ...prev, [taskId]: !isTaskCollapsed(taskId) }));
  };

  const orderedStatuses = statusOrder
    .map((statusKey) => statuses.find((status) => status.key === statusKey))
    .filter((status): status is ProjectStatus => Boolean(status));

  const getTasksForStatus = (statusKey: string) => {
    const ids = taskOrder[statusKey] ?? filteredTasks.filter((task) => task.status === statusKey).map((task) => task.id);
    return ids
      .map((id) => filteredTasks.find((task) => task.id === id))
      .filter((task): task is Task => Boolean(task));
  };

  const resetDrag = () => {
    setDragType(null);
    setDragSourceKey(null);
    setDragTargetKey(null);
  };

  const moveStatus = async (sourceKey: string, destinationKey: string) => {
    const nextOrder = [...statusOrder];
    const sourceIndex = nextOrder.indexOf(sourceKey);
    const destinationIndex = nextOrder.indexOf(destinationKey);
    if (sourceIndex === -1 || destinationIndex === -1 || sourceKey === destinationKey) return;
    nextOrder.splice(sourceIndex, 1);
    nextOrder.splice(destinationIndex, 0, sourceKey);
    setStatusOrder(nextOrder);
    if (onStatusReorder) await onStatusReorder(nextOrder);
  };

  const moveTask = async (taskId: string, destinationStatusKey: string, destinationTaskId?: string) => {
    const task = filteredTasks.find((item) => item.id === taskId);
    if (!task) return;
    const sourceStatusKey = task.status;
    const nextTaskOrder = { ...taskOrder };
    nextTaskOrder[sourceStatusKey] = (nextTaskOrder[sourceStatusKey] ?? []).filter((id) => id !== taskId);
    const destinationList = nextTaskOrder[destinationStatusKey] ?? [];
    if (destinationTaskId) {
      const insertIndex = destinationList.indexOf(destinationTaskId);
      if (insertIndex === -1) {
        nextTaskOrder[destinationStatusKey] = [taskId, ...destinationList];
      } else {
        nextTaskOrder[destinationStatusKey] = [
          ...destinationList.slice(0, insertIndex),
          taskId,
          ...destinationList.slice(insertIndex)
        ];
      }
    } else {
      nextTaskOrder[destinationStatusKey] = [taskId, ...destinationList];
    }
    setTaskOrder(nextTaskOrder);
    if (sourceStatusKey !== destinationStatusKey) {
      await onUpdateStatus(task, destinationStatusKey);
    }
  };

  const handleStatusDragStart = (statusKey: string) => (event: DragEvent<HTMLDivElement>) => {
    setDragType("status");
    setDragSourceKey(statusKey);
    event.dataTransfer.effectAllowed = "move";
  };

  const handleStatusDragOver = (statusKey: string) => (event: DragEvent<HTMLDivElement>) => {
    if (dragType === "status") {
      event.preventDefault();
      setDragTargetKey(statusKey);
    }
    if (dragType === "task") {
      event.preventDefault();
    }
  };

  const handleStatusDrop = (statusKey: string) => async (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    if (dragType === "status" && dragSourceKey) {
      await moveStatus(dragSourceKey, statusKey);
    }
    if (dragType === "task" && dragSourceKey) {
      await moveTask(dragSourceKey, statusKey);
    }
    resetDrag();
  };

  const handleTaskDragStart = (taskId: string) => (event: DragEvent<HTMLElement>) => {
    setDragType("task");
    setDragSourceKey(taskId);
    event.dataTransfer.effectAllowed = "move";
  };

  const handleTaskDragOver = (taskId: string) => (event: DragEvent<HTMLElement>) => {
    if (dragType === "task") {
      event.preventDefault();
      setDragTargetKey(taskId);
    }
  };

  const handleTaskDrop = (taskId: string, statusKey: string) => async (event: DragEvent<HTMLElement>) => {
    event.preventDefault();
    event.stopPropagation();
    if (dragType === "task" && dragSourceKey && dragSourceKey !== taskId) {
      await moveTask(dragSourceKey, statusKey, taskId);
    }
    resetDrag();
  };

  const handleDragEnd = () => {
    resetDrag();
  };

  return (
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

      <section className="grid gap-6">
        {orderedStatuses.map((status) => (
          <div
            key={status.id}
            draggable
            onDragStart={handleStatusDragStart(status.key)}
            onDragOver={handleStatusDragOver(status.key)}
            onDrop={handleStatusDrop(status.key)}
            onDragEnd={handleDragEnd}
            className={`card w-full p-4 transition ${dragType === "status" && dragTargetKey === status.key ? "ring-2 ring-indigo-500/50" : ""}`}
          >
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-white/10 px-2 py-1 text-xs font-semibold text-slate-200">⇅</span>
                <h2 className="font-semibold">{status.label}</h2>
              </div>
              <span className="inline-flex rounded-md px-2 py-1 text-xs" style={{ background: `${status.color}24`, color: status.color }}>
                {filteredTasks.filter((task) => task.status === status.key).length}
              </span>
            </div>
            <div
              className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4"
              onDragOver={(event) => {
                if (dragType === "task") event.preventDefault();
              }}
              onDrop={async (event) => {
                event.preventDefault();
                if (dragType === "task" && dragSourceKey) {
                  await moveTask(dragSourceKey, status.key);
                }
                resetDrag();
              }}
            >
              {getTasksForStatus(status.key).map((task) => (
                <article
                  key={task.id}
                  draggable
                  onDragStart={handleTaskDragStart(task.id)}
                  onDragOver={handleTaskDragOver(task.id)}
                  onDrop={handleTaskDrop(task.id, status.key)}
                  onDragEnd={handleDragEnd}
                  onClick={() => {
                    if (dragType === null) onTaskClick(task);
                  }}
                  className={`group h-full rounded-xl border border-white/10 bg-slate-950/70 p-4 transition hover:-translate-y-0.5 hover:border-indigo-400/60 hover:bg-slate-950 cursor-pointer ${dragType === "task" && dragTargetKey === task.id ? "ring-2 ring-indigo-500/50" : ""}`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        {task.task_key && <span className="rounded-full bg-white/10 px-2 py-1 text-[11px] font-semibold text-indigo-200">{task.task_key}</span>}
                        <span
                          className="rounded-full px-2 py-1 text-[11px] font-semibold"
                          style={{ background: `${taskTypeColor(task.task_type_key, taskTypes)}24`, color: taskTypeColor(task.task_type_key, taskTypes) }}
                        >
                          {taskTypeLabel(task.task_type_key, taskTypes)}
                        </span>
                      </div>
                      <h3 className="mt-3 text-sm font-semibold text-white">{task.title}</h3>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        className="rounded-full border border-white/10 bg-slate-900/70 p-1 text-slate-400 transition hover:bg-white/10 hover:text-white"
                        onClick={(event) => {
                          event.stopPropagation();
                          toggleTaskCollapse(task.id);
                        }}
                        aria-expanded={!isTaskCollapsed(task.id)}
                        title={isTaskCollapsed(task.id) ? "Expand task" : "Collapse task"}
                      >
                        {isTaskCollapsed(task.id) ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
                      </button>
                      {editable && (
                        <button
                          className="text-slate-500 transition hover:text-indigo-300"
                          onClick={(event) => {
                            event.stopPropagation();
                            onEditTask(task);
                          }}
                          title="Edit task"
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                      )}
                      {managerial && (
                        <button
                          className="text-slate-500 transition hover:text-rose-300"
                          onClick={(event) => {
                            event.stopPropagation();
                            onDeleteTask(task.id);
                          }}
                          title="Delete task"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className={isTaskCollapsed(task.id) ? "hidden" : "block"}>
                    <p className="mt-3 text-xs text-slate-400">{task.description || "No description"}</p>
                    <div className="mt-4 flex flex-wrap gap-2 text-xs text-slate-300">
                      {task.version_tag && <span className="rounded-full bg-white/8 px-2 py-1">{task.version_tag}</span>}
                      {task.due_date && <span className="rounded-full bg-white/8 px-2 py-1">{task.due_date}</span>}
                      <span className="rounded-full bg-white/8 px-2 py-1">
                        Assignee: {members.find((member) => member.user_id === task.assignee_id)?.email ?? "Unassigned"}
                      </span>
                    </div>
                    {editable && (
                      <select
                        className="input mt-3"
                        value={task.status}
                        onClick={(event) => event.stopPropagation()}
                        onChange={(event) => onUpdateStatus(task, event.target.value)}
                      >
                        {statuses.map((item) => (
                          <option key={item.id} value={item.key}>
                            {statusLabel(item.key, statuses)}
                          </option>
                        ))}
                      </select>
                    )}
                    <div className="mt-4 rounded-2xl bg-slate-900/80 p-3 text-sm text-slate-200">
                      <div className="mb-3 flex items-center justify-between gap-2">
                        <span className="font-semibold">Comments</span>
                        <span className="text-xs text-slate-400">{comments.filter((comment) => comment.task_id === task.id).length} total</span>
                      </div>
                      <div className="space-y-3">
                        {comments.filter((comment) => comment.task_id === task.id).map((comment) => (
                          <div key={comment.id} className="rounded-2xl border border-white/10 bg-slate-950 p-3">
                            <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                              <span>{comment.author_email}</span>
                              <span>{new Date(comment.created_at).toLocaleString()}</span>
                            </div>
                            <p className="mt-2 text-sm text-slate-200">{comment.content}</p>
                          </div>
                        ))}
                        {comments.filter((comment) => comment.task_id === task.id).length === 0 && (
                          <p className="rounded-2xl border border-dashed border-white/10 bg-slate-950/70 p-3 text-xs text-slate-500">No comments yet.</p>
                        )}
                      </div>
                      {editable && (
                        <form
                          className="mt-4 space-y-3"
                          onClick={(event) => event.stopPropagation()}
                          onSubmit={(event: FormEvent<HTMLFormElement>) => {
                            event.preventDefault();
                            const content = (commentDrafts[task.id] ?? "").trim();
                            if (!content) return;
                            onCommentSubmit(task.id, content);
                            setCommentDrafts((prev) => ({ ...prev, [task.id]: "" }));
                          }}
                        >
                          <textarea
                            className="input h-24 w-full resize-none"
                            value={commentDrafts[task.id] ?? ""}
                            onChange={(event) => setCommentDrafts((prev) => ({ ...prev, [task.id]: event.target.value }))}
                            placeholder="Add a comment..."
                          />
                          <button type="submit" className="btn-primary w-full" onClick={(event) => event.stopPropagation()}>
                            <Save className="h-4 w-4" />
                            Post Comment
                          </button>
                        </form>
                      )}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </div>
        ))}
      </section>
    </>
  );
}

function TeamView({
  managerial,
  members,
  projectId,
  onMessage,
  onReloadMembers
}: {
  managerial: boolean;
  members: MemberWithEmail[];
  projectId: string;
  onMessage: (message: string) => void;
  onReloadMembers: () => Promise<void>;
}) {
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<Role>("member");

  async function invite(event: FormEvent) {
    event.preventDefault();
    onMessage("");
    const { error } = await supabase.rpc("invite_project_member_by_email", {
      target_project_id: projectId,
      invite_email: inviteEmail,
      invite_role: inviteRole
    });
    if (error) onMessage(error.message);
    else {
      setInviteEmail("");
      await onReloadMembers();
    }
  }

  async function changeRole(userId: string, nextRole: Role) {
    const { error } = await supabase.from("project_members").update({ role: nextRole }).eq("project_id", projectId).eq("user_id", userId);
    if (error) onMessage(error.message);
    else await onReloadMembers();
  }

  return (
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

      {managerial && (
        <form onSubmit={invite} className="card h-fit space-y-4 p-5">
          <h2 className="text-lg font-semibold">Invite Member</h2>
          <input className="input" type="email" placeholder="name@company.com" value={inviteEmail} onChange={(event) => setInviteEmail(event.target.value)} required />
          <select className="input" value={inviteRole} onChange={(event) => setInviteRole(event.target.value as Role)}>
            {roles
              .filter((item) => item !== "owner")
              .map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
          </select>
          <button className="btn-primary w-full">Invite</button>
        </form>
      )}
    </section>
  );
}

function SettingsView({
  project,
  versions,
  statuses,
  taskTypes,
  taskFields,
  canDelete,
  onDeleteProject,
  onMessage,
  onReload
}: {
  project: Project;
  versions: Version[];
  statuses: ProjectStatus[];
  taskTypes: ProjectTaskType[];
  taskFields: ProjectTaskField[];
  canDelete: boolean;
  onDeleteProject: () => Promise<void>;
  onMessage: (message: string) => void;
  onReload: () => Promise<void>;
}) {
  const [name, setName] = useState(project.name);
  const [projectKey, setProjectKey] = useState(project.project_key);
  const [description, setDescription] = useState(project.description ?? "");
  const [versionTag, setVersionTag] = useState("");
  const [versionNotes, setVersionNotes] = useState("");
  const [statusLabelValue, setStatusLabelValue] = useState("");
  const [statusKey, setStatusKey] = useState("");
  const [statusColor, setStatusColor] = useState("#a78bfa");
  const [typeLabelValue, setTypeLabelValue] = useState("");
  const [typeKey, setTypeKey] = useState("");
  const [typeColor, setTypeColor] = useState("#60a5fa");
  const [fieldLabelValue, setFieldLabelValue] = useState("");
  const [fieldKey, setFieldKey] = useState("");
  const [fieldType, setFieldType] = useState("text");
  const [fieldRequired, setFieldRequired] = useState(false);
  const [fieldOptions, setFieldOptions] = useState("");

  async function saveProject(event: FormEvent) {
    event.preventDefault();
    const cleanProjectKey = projectKey.trim().toUpperCase().replace(/[^A-Z0-9]+/g, "").slice(0, 6);
    const { error } = await supabase.from("projects").update({ name, description, project_key: cleanProjectKey }).eq("id", project.id);
    if (error) onMessage(error.message);
    else await onReload();
  }

  async function addVersion(event: FormEvent) {
    event.preventDefault();
    const { error } = await supabase.from("versions").insert({ project_id: project.id, tag: versionTag, notes: versionNotes });
    if (error) onMessage(error.message);
    else {
      setVersionTag("");
      setVersionNotes("");
      await onReload();
    }
  }

  async function deleteVersion(versionId: string) {
    const { error } = await supabase.from("versions").delete().eq("id", versionId);
    if (error) onMessage(error.message);
    else await onReload();
  }

  async function renameVersion(version: Version, tag: string) {
    const { error } = await supabase.from("versions").update({ tag }).eq("id", version.id);
    if (error) onMessage(error.message);
    else await onReload();
  }

  async function addStatus(event: FormEvent) {
    event.preventDefault();
    const key = (statusKey || statusLabelValue).trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
    const nextPosition = Math.max(0, ...statuses.map((status) => status.position)) + 10;
    const { error } = await supabase.from("project_statuses").insert({
      project_id: project.id,
      key,
      label: statusLabelValue,
      color: statusColor,
      position: nextPosition
    });
    if (error) onMessage(error.message);
    else {
      setStatusLabelValue("");
      setStatusKey("");
      await onReload();
    }
  }

  async function updateStatus(status: ProjectStatus, updates: Partial<ProjectStatus>) {
    const { error } = await supabase.from("project_statuses").update(updates).eq("id", status.id);
    if (error) onMessage(error.message);
    else await onReload();
  }

  async function deleteStatus(status: ProjectStatus) {
    const hasTasks = await supabase.from("tasks").select("id", { count: "exact", head: true }).eq("project_id", project.id).eq("status", status.key);
    if ((hasTasks.count ?? 0) > 0) {
      onMessage("Move or delete tasks in this status before deleting it.");
      return;
    }
    const { error } = await supabase.from("project_statuses").delete().eq("id", status.id);
    if (error) onMessage(error.message);
    else await onReload();
  }

  async function addTaskType(event: FormEvent) {
    event.preventDefault();
    const key = (typeKey || typeLabelValue).trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
    const nextPosition = Math.max(0, ...taskTypes.map((type) => type.position)) + 10;
    const { error } = await supabase.from("project_task_types").insert({
      project_id: project.id,
      key,
      label: typeLabelValue,
      color: typeColor,
      position: nextPosition
    });
    if (error) onMessage(error.message);
    else {
      setTypeLabelValue("");
      setTypeKey("");
      await onReload();
    }
  }

  async function updateTaskType(taskType: ProjectTaskType, updates: Partial<ProjectTaskType>) {
    const { error } = await supabase.from("project_task_types").update(updates).eq("id", taskType.id);
    if (error) onMessage(error.message);
    else await onReload();
  }

  async function deleteTaskType(taskType: ProjectTaskType) {
    const hasTasks = await supabase.from("tasks").select("id", { count: "exact", head: true }).eq("project_id", project.id).eq("task_type_key", taskType.key);
    if ((hasTasks.count ?? 0) > 0) {
      onMessage("Move or delete tasks with this type before deleting it.");
      return;
    }
    const { error } = await supabase.from("project_task_types").delete().eq("id", taskType.id);
    if (error) onMessage(error.message);
    else await onReload();
  }

  async function addTaskField(event: FormEvent) {
    event.preventDefault();
    const key = (fieldKey || fieldLabelValue).trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
    const nextPosition = Math.max(0, ...taskFields.map((field) => field.position)) + 10;
    const optionsList = fieldOptions.trim() ? fieldOptions.split(",").map((option) => option.trim()).filter(Boolean) : null;
    const { error } = await supabase.from("project_task_fields").insert({
      project_id: project.id,
      key,
      label: fieldLabelValue,
      field_type: fieldType,
      required: fieldRequired,
      options: optionsList,
      position: nextPosition
    });
    if (error) onMessage(error.message);
    else {
      setFieldLabelValue("");
      setFieldKey("");
      setFieldType("text");
      setFieldRequired(false);
      setFieldOptions("");
      await onReload();
    }
  }

  async function updateTaskField(field: ProjectTaskField, updates: Partial<ProjectTaskField>) {
    const { error } = await supabase.from("project_task_fields").update(updates).eq("id", field.id);
    if (error) onMessage(error.message);
    else await onReload();
  }

  async function deleteTaskField(field: ProjectTaskField) {
    const { error } = await supabase.from("project_task_fields").delete().eq("id", field.id);
    if (error) onMessage(error.message);
    else await onReload();
  }

  return (
    <section className="grid gap-6 xl:grid-cols-2">
      <form onSubmit={saveProject} className="card space-y-4 p-5">
        <h2 className="text-lg font-semibold">Project Details</h2>
        <input className="input" value={name} onChange={(event) => setName(event.target.value)} required />
        <input className="input" value={projectKey} onChange={(event) => setProjectKey(event.target.value)} placeholder="Project key" required />
        <textarea className="input min-h-28" value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Description" />
        <button className="btn-primary">
          <Save className="h-4 w-4" />
          Save Project
        </button>
        {canDelete && (
          <button type="button" className="btn-ghost text-rose-200" onClick={onDeleteProject}>
            <Trash2 className="h-4 w-4" />
            Delete Project
          </button>
        )}
      </form>

      <div className="card space-y-4 p-5">
        <h2 className="text-lg font-semibold">Versions</h2>
        <form onSubmit={addVersion} className="grid gap-3 md:grid-cols-[1fr_1fr_auto]">
          <input className="input" placeholder="v1.1" value={versionTag} onChange={(event) => setVersionTag(event.target.value)} required />
          <input className="input" placeholder="Notes" value={versionNotes} onChange={(event) => setVersionNotes(event.target.value)} />
          <button className="btn-primary">Add</button>
        </form>
        <div className="space-y-2">
          {versions.map((version) => (
            <div key={version.id} className="grid gap-3 rounded-lg border border-white/10 bg-slate-950/40 p-3 md:grid-cols-[1fr_auto]">
              <input className="input" defaultValue={version.tag} onBlur={(event) => event.target.value !== version.tag && renameVersion(version, event.target.value)} />
              <button className="btn-ghost text-rose-200" onClick={() => deleteVersion(version.id)}>
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="card space-y-4 p-5 xl:col-span-2">
        <h2 className="text-lg font-semibold">Statuses</h2>
        <form onSubmit={addStatus} className="grid gap-3 md:grid-cols-[1fr_1fr_120px_auto]">
          <input className="input" placeholder="Deferred" value={statusLabelValue} onChange={(event) => setStatusLabelValue(event.target.value)} required />
          <input className="input" placeholder="deferred" value={statusKey} onChange={(event) => setStatusKey(event.target.value)} />
          <input className="input h-10" type="color" value={statusColor} onChange={(event) => setStatusColor(event.target.value)} />
          <button className="btn-primary">Add Status</button>
        </form>
        <div className="grid gap-3 md:grid-cols-2">
          {statuses.map((status) => (
            <div key={status.id} className="grid gap-3 rounded-lg border border-white/10 bg-slate-950/40 p-3 md:grid-cols-[1fr_120px_48px]">
              <input className="input" defaultValue={status.label} onBlur={(event) => event.target.value !== status.label && updateStatus(status, { label: event.target.value })} />
              <input className="input h-10" type="color" defaultValue={status.color} onBlur={(event) => event.target.value !== status.color && updateStatus(status, { color: event.target.value })} />
              <button className="btn-ghost px-3 text-rose-200" onClick={() => deleteStatus(status)} title="Delete status">
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="card space-y-4 p-5 xl:col-span-2">
        <h2 className="text-lg font-semibold">Task Types</h2>
        <form onSubmit={addTaskType} className="grid gap-3 md:grid-cols-[1fr_1fr_120px_auto]">
          <input className="input" placeholder="Documentation Task" value={typeLabelValue} onChange={(event) => setTypeLabelValue(event.target.value)} required />
          <input className="input" placeholder="documentation_task" value={typeKey} onChange={(event) => setTypeKey(event.target.value)} />
          <input className="input h-10" type="color" value={typeColor} onChange={(event) => setTypeColor(event.target.value)} />
          <button className="btn-primary">Add Type</button>
        </form>
        <div className="grid gap-3 md:grid-cols-2">
          {taskTypes.map((taskType) => (
            <div key={taskType.id} className="grid gap-3 rounded-lg border border-white/10 bg-slate-950/40 p-3 md:grid-cols-[1fr_120px_48px]">
              <input className="input" defaultValue={taskType.label} onBlur={(event) => event.target.value !== taskType.label && updateTaskType(taskType, { label: event.target.value })} />
              <input className="input h-10" type="color" defaultValue={taskType.color} onBlur={(event) => event.target.value !== taskType.color && updateTaskType(taskType, { color: event.target.value })} />
              <button className="btn-ghost px-3 text-rose-200" onClick={() => deleteTaskType(taskType)} title="Delete task type">
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="card space-y-4 p-5 xl:col-span-2">
        <h2 className="text-lg font-semibold">Task Fields</h2>
        <form onSubmit={addTaskField} className="grid gap-3 md:grid-cols-[1fr_1fr_1fr_120px_auto]">
          <input className="input" placeholder="Field label" value={fieldLabelValue} onChange={(event) => setFieldLabelValue(event.target.value)} required />
          <input className="input" placeholder="field_key" value={fieldKey} onChange={(event) => setFieldKey(event.target.value)} />
          <select className="input" value={fieldType} onChange={(event) => setFieldType(event.target.value)}>
            <option value="text">Text</option>
            <option value="textarea">Textarea</option>
            <option value="date">Date</option>
            <option value="number">Number</option>
            <option value="select">Select</option>
          </select>
          <label className="flex items-center gap-2 text-sm text-slate-300">
            <input type="checkbox" checked={fieldRequired} onChange={(event) => setFieldRequired(event.target.checked)} />
            Required
          </label>
          <button className="btn-primary">Add Field</button>
        </form>
        {fieldType === "select" && (
          <div className="grid gap-3">
            <label className="text-sm text-slate-400">Select options (comma separated)</label>
            <input className="input" value={fieldOptions} onChange={(event) => setFieldOptions(event.target.value)} placeholder="Option A, Option B, Option C" />
          </div>
        )}
        <div className="grid gap-3 md:grid-cols-2">
          {taskFields.map((field) => (
            <div key={field.id} className="grid gap-3 rounded-lg border border-white/10 bg-slate-950/40 p-3 md:grid-cols-[1fr_120px_120px_48px]">
              <input className="input" defaultValue={field.label} onBlur={(event) => event.target.value !== field.label && updateTaskField(field, { label: event.target.value })} />
              <select className="input h-10" defaultValue={field.field_type} onBlur={(event) => event.target.value !== field.field_type && updateTaskField(field, { field_type: event.target.value })}>
                <option value="text">Text</option>
                <option value="textarea">Textarea</option>
                <option value="date">Date</option>
                <option value="number">Number</option>
                <option value="select">Select</option>
              </select>
              <button className={`btn-ghost px-3 ${field.required ? "text-emerald-300" : "text-slate-300"}`} onClick={() => updateTaskField(field, { required: !field.required })}>
                {field.required ? "Required" : "Optional"}
              </button>
              <button className="btn-ghost px-3 text-rose-200" onClick={() => deleteTaskField(field)} title="Delete field">
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </section>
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
  statuses,
  taskTypes,
  taskFields,
  task,
  onClose,
  onSubmit
}: {
  members: MemberWithEmail[];
  versions: Version[];
  statuses: ProjectStatus[];
  taskTypes: ProjectTaskType[];
  taskFields: ProjectTaskField[];
  task?: Task | null;
  onClose: () => void;
  onSubmit: (values: Partial<Task>, taskId?: string) => Promise<void>;
}) {
  const [title, setTitle] = useState(task?.title ?? "");
  const [description, setDescription] = useState(task?.description ?? "");
  const [status, setStatus] = useState<TaskStatus>(task?.status ?? statuses[0]?.key ?? "pending");
  const [taskTypeKey, setTaskTypeKey] = useState(task?.task_type_key ?? taskTypes[0]?.key ?? "story");
  const [assigneeId, setAssigneeId] = useState(task?.assignee_id ?? "");
  const [dueDate, setDueDate] = useState(task?.due_date ?? "");
  const [versionTag, setVersionTag] = useState(task?.version_tag ?? versions[0]?.tag ?? "");
  const [customFields, setCustomFields] = useState<Record<string, any>>(task?.custom_fields ?? {});

  useEffect(() => {
    setTitle(task?.title ?? "");
    setDescription(task?.description ?? "");
    setStatus(task?.status ?? statuses[0]?.key ?? "pending");
    setTaskTypeKey(task?.task_type_key ?? taskTypes[0]?.key ?? "story");
    setAssigneeId(task?.assignee_id ?? "");
    setDueDate(task?.due_date ?? "");
    setVersionTag(task?.version_tag ?? versions[0]?.tag ?? "");
    setCustomFields(task?.custom_fields ?? {});
  }, [task, statuses, taskTypes, versions]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    await onSubmit(
      {
        title,
        description,
        status,
        task_type_key: taskTypeKey,
        assignee_id: assigneeId || null,
        due_date: dueDate || null,
        version_tag: versionTag || null,
        custom_fields: customFields
      },
      task?.id
    );
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4">
      <form onSubmit={submit} className="card w-full max-w-xl space-y-4 p-6">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-semibold">{task ? "Edit task" : "Add task"}</h2>
          <button type="button" className="text-sm text-muted hover:text-white" onClick={onClose}>
            Close
          </button>
        </div>
        <input className="input" placeholder="Title" value={title} onChange={(event) => setTitle(event.target.value)} required />
        <textarea className="input min-h-28" placeholder="Description" value={description} onChange={(event) => setDescription(event.target.value)} />
        <div className="grid gap-4 sm:grid-cols-2">
          <select className="input" value={status} onChange={(event) => setStatus(event.target.value)}>
            {statuses.map((item) => (
              <option key={item.id} value={item.key}>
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
          <select className="input" value={taskTypeKey} onChange={(event) => setTaskTypeKey(event.target.value)}>
            {taskTypes.map((item) => (
              <option key={item.id} value={item.key}>
                {item.label}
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
        {taskFields.length > 0 && (
          <div className="grid gap-4">
            <h3 className="text-base font-semibold">Custom fields</h3>
            {taskFields.map((field) => {
              const value = customFields[field.key] ?? "";
              const sharedProps = {
                id: `custom-field-${field.key}`,
                className: "input",
                value,
                required: field.required,
                onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
                  setCustomFields((current) => ({
                    ...current,
                    [field.key]: field.field_type === "number" ? event.target.value : event.target.value
                  }));
                }
              };

              return (
                <div key={field.id} className="grid gap-2">
                  <label htmlFor={sharedProps.id} className="text-sm text-slate-300">
                    {field.label}
                    {field.required ? " *" : ""}
                  </label>
                  {field.field_type === "textarea" ? (
                    <textarea {...sharedProps} className="input min-h-24" />
                  ) : field.field_type === "select" ? (
                    <select {...sharedProps}>
                      <option value="">Select an option</option>
                      {(field.options ?? []).map((option) => (
                        <option key={option} value={option}>
                          {option}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      {...sharedProps}
                      type={field.field_type === "date" ? "date" : field.field_type === "number" ? "number" : "text"}
                    />
                  )}
                </div>
              );
            })}
          </div>
        )}
        <button className="btn-primary w-full">{task ? "Save changes" : "Create task"}</button>
      </form>
    </div>
  );
}
