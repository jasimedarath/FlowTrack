"use client";

import { ArrowLeft, Edit3, Save, Trash2 } from "lucide-react";
import { useParams, useRouter } from "next/navigation";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { supabase } from "@/lib/supabase";
import { type MemberWithEmail, type Task, type TaskComment, type ProjectStatus, type ProjectTaskField, type ProjectTaskType } from "@/lib/types";
import { canEditTasks, canManageProject, statusLabel, taskTypeColor, taskTypeLabel } from "@/lib/utils";

export default function TaskDetailPage() {
  const params = useParams<{ id: string; taskId: string }>();
  const router = useRouter();
  const projectId = params.id;
  const taskId = params.taskId;

  const [task, setTask] = useState<Task | null>(null);
  const [comments, setComments] = useState<TaskComment[]>([]);
  const [members, setMembers] = useState<MemberWithEmail[]>([]);
  const [statuses, setStatuses] = useState<ProjectStatus[]>([]);
  const [taskTypes, setTaskTypes] = useState<ProjectTaskType[]>([]);
  const [taskFields, setTaskFields] = useState<ProjectTaskField[]>([]);
  const [role, setRole] = useState<"owner" | "admin" | "member" | "viewer">("viewer");
  const [isEditing, setIsEditing] = useState(false);
  const [commentDraft, setCommentDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");

  const [formData, setFormData] = useState<Partial<Task>>({});

  useEffect(() => {
    loadTaskDetails();
  }, [taskId, projectId]);

  async function loadTaskDetails() {
    setLoading(true);
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) {
      router.replace("/login");
      return;
    }

    const [
      { data: taskData },
      { data: commentData },
      { data: memberData },
      { data: statusData },
      { data: typeData },
      { data: fieldData },
      { data: membershipData }
    ] = await Promise.all([
      supabase.from("tasks").select("*").eq("id", taskId).single(),
      supabase.from("comments").select("*").eq("task_id", taskId).order("created_at", { ascending: true }),
      supabase.rpc("list_project_members", { target_project_id: projectId }),
      supabase.from("project_statuses").select("*").eq("project_id", projectId).order("position", { ascending: true }),
      supabase.from("project_task_types").select("*").eq("project_id", projectId).order("position", { ascending: true }),
      supabase.from("project_task_fields").select("*").eq("project_id", projectId).order("position", { ascending: true }),
      supabase.from("project_members").select("*").eq("project_id", projectId).eq("user_id", userData.user.id).single()
    ]);

    if (taskData) {
      setTask(taskData as Task);
      setFormData(taskData as Task);
    }
    setComments((commentData as TaskComment[]) ?? []);
    setMembers((memberData as MemberWithEmail[]) ?? []);
    setStatuses((statusData as ProjectStatus[]) ?? []);
    setTaskTypes((typeData as ProjectTaskType[]) ?? []);
    setTaskFields((fieldData as ProjectTaskField[]) ?? []);
    if (membershipData) setRole(membershipData.role);
    setLoading(false);
  }

  const editable = useMemo(() => canEditTasks(role), [role]);
  const managerial = useMemo(() => canManageProject(role), [role]);

  async function updateTask() {
    if (!task) return;
    const { error } = await supabase.from("tasks").update(formData).eq("id", taskId);
    if (error) {
      setMessage(error.message);
    } else {
      setTask({ ...task, ...formData });
      setIsEditing(false);
      setMessage("");
    }
  }

  async function addComment(event: FormEvent) {
    event.preventDefault();
    if (!commentDraft.trim()) return;

    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) return;

    const { error } = await supabase.from("comments").insert({
      task_id: taskId,
      author_email: userData.user.email ?? "Unknown",
      content: commentDraft
    });

    if (error) {
      setMessage(error.message);
    } else {
      setCommentDraft("");
      await loadTaskDetails();
    }
  }

  async function deleteTask() {
    if (!confirm("Are you sure you want to delete this task?")) return;
    const { error } = await supabase.from("tasks").delete().eq("id", taskId);
    if (error) {
      setMessage(error.message);
    } else {
      router.replace(`/projects/${projectId}`);
    }
  }

  if (loading) {
    return (
      <AppShell>
        <div className="grid min-h-[60vh] place-items-center">
          <div className="text-center">
            <div className="mx-auto h-10 w-10 animate-spin rounded-full border-2 border-indigo-400 border-t-transparent" />
            <p className="mt-4 text-sm text-muted">Loading task details</p>
          </div>
        </div>
      </AppShell>
    );
  }

  if (!task) {
    return (
      <AppShell>
        <div className="text-center py-12">
          <p className="text-muted">Task not found</p>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="mb-6 flex items-center justify-between">
        <button
          type="button"
          className="btn-ghost inline-flex items-center gap-2"
          onClick={() => router.back()}
        >
          <ArrowLeft className="h-4 w-4" />
          Back
        </button>
        <div className="flex items-center gap-2">
          {editable && !isEditing && (
            <button className="btn-ghost" onClick={() => setIsEditing(true)}>
              <Edit3 className="h-4 w-4" />
              Edit
            </button>
          )}
          {isEditing && (
            <>
              <button className="btn-primary" onClick={updateTask}>
                <Save className="h-4 w-4" />
                Save
              </button>
              <button className="btn-ghost" onClick={() => { setIsEditing(false); setFormData(task); }}>
                Cancel
              </button>
            </>
          )}
          {managerial && (
            <button className="btn-ghost text-rose-400 hover:text-rose-300" onClick={deleteTask}>
              <Trash2 className="h-4 w-4" />
              Delete
            </button>
          )}
        </div>
      </div>

      {message && <div className="mb-4 rounded-md border border-rose-400/30 bg-rose-400/10 p-3 text-sm text-rose-100">{message}</div>}

      <div className="grid gap-6 xl:grid-cols-3">
        {/* Main Content */}
        <div className="xl:col-span-2 space-y-6">
          {/* Header */}
          <div className="card p-6">
            <div className="flex items-start justify-between gap-4">
              <div className="flex-1">
                <div className="flex flex-wrap items-center gap-2 mb-2">
                  {task.task_key && <span className="rounded-full bg-indigo-400/20 px-3 py-1 text-sm font-semibold text-indigo-200">{task.task_key}</span>}
                  <span
                    className="rounded-full px-3 py-1 text-sm font-semibold"
                    style={{ background: `${taskTypeColor(task.task_type_key, taskTypes)}24`, color: taskTypeColor(task.task_type_key, taskTypes) }}
                  >
                    {taskTypeLabel(task.task_type_key, taskTypes)}
                  </span>
                </div>
                {isEditing ? (
                  <input
                    type="text"
                    className="input text-2xl font-bold w-full"
                    value={formData.title ?? task.title}
                    onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  />
                ) : (
                  <h1 className="text-3xl font-bold text-white">{task.title}</h1>
                )}
              </div>
            </div>
          </div>

          {/* Description */}
          <div className="card p-6">
            <h2 className="text-lg font-semibold mb-3">Description</h2>
            {isEditing ? (
              <textarea
                className="input w-full h-32 resize-none"
                value={formData.description ?? task.description ?? ""}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              />
            ) : (
              <p className="text-slate-300">{task.description || "No description"}</p>
            )}
          </div>

          {/* Custom Fields */}
          {taskFields.length > 0 && (
            <div className="card p-6">
              <h2 className="text-lg font-semibold mb-3">Custom Fields</h2>
              <div className="grid gap-4">
                {taskFields.map((field) => {
                  const value = formData.custom_fields?.[field.key] ?? task.custom_fields?.[field.key] ?? "";
                  const setValue = (nextValue: any) =>
                    setFormData((current) => ({
                      ...current,
                      custom_fields: {
                        ...((current.custom_fields as Record<string, any>) ?? task.custom_fields ?? {}),
                        [field.key]: nextValue
                      }
                    }));

                  return (
                    <div key={field.id}>
                      <h3 className="text-sm font-medium text-slate-200">{field.label}</h3>
                      {isEditing ? (
                        field.field_type === "textarea" ? (
                          <textarea
                            className="input w-full min-h-24 resize-none"
                            value={value}
                            onChange={(e) => setValue(e.target.value)}
                            required={field.required}
                          />
                        ) : field.field_type === "select" ? (
                          <select
                            className="input w-full"
                            value={value}
                            onChange={(e) => setValue(e.target.value)}
                            required={field.required}
                          >
                            <option value="">Select an option</option>
                            {(field.options ?? []).map((option) => (
                              <option key={option} value={option}>
                                {option}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <input
                            className="input w-full"
                            type={field.field_type === "date" ? "date" : field.field_type === "number" ? "number" : "text"}
                            value={value}
                            onChange={(e) => setValue(field.field_type === "number" ? e.target.value : e.target.value)}
                            required={field.required}
                          />
                        )
                      ) : (
                        <p className="text-slate-300">{value || "Not specified"}</p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Acceptance Criteria */}
          {(task.acceptance_criteria || isEditing) && (
            <div className="card p-6">
              <h2 className="text-lg font-semibold mb-3">Acceptance Criteria</h2>
              {isEditing ? (
                <textarea
                  className="input w-full h-24 resize-none"
                  value={formData.acceptance_criteria ?? task.acceptance_criteria ?? ""}
                  onChange={(e) => setFormData({ ...formData, acceptance_criteria: e.target.value })}
                />
              ) : (
                <p className="text-slate-300">{task.acceptance_criteria || "Not specified"}</p>
              )}
            </div>
          )}

          {/* Root Cause */}
          {(task.root_cause || isEditing) && (
            <div className="card p-6">
              <h2 className="text-lg font-semibold mb-3">Root Cause</h2>
              {isEditing ? (
                <textarea
                  className="input w-full h-24 resize-none"
                  value={formData.root_cause ?? task.root_cause ?? ""}
                  onChange={(e) => setFormData({ ...formData, root_cause: e.target.value })}
                />
              ) : (
                <p className="text-slate-300">{task.root_cause || "Not specified"}</p>
              )}
            </div>
          )}

          {/* Fix Information */}
          {(task.fix_information || isEditing) && (
            <div className="card p-6">
              <h2 className="text-lg font-semibold mb-3">Fix Information</h2>
              {isEditing ? (
                <textarea
                  className="input w-full h-24 resize-none"
                  value={formData.fix_information ?? task.fix_information ?? ""}
                  onChange={(e) => setFormData({ ...formData, fix_information: e.target.value })}
                />
              ) : (
                <p className="text-slate-300">{task.fix_information || "Not specified"}</p>
              )}
            </div>
          )}

          {/* Resolution Details */}
          {(task.resolution_details || isEditing) && (
            <div className="card p-6">
              <h2 className="text-lg font-semibold mb-3">Resolution Details</h2>
              {isEditing ? (
                <textarea
                  className="input w-full h-24 resize-none"
                  value={formData.resolution_details ?? task.resolution_details ?? ""}
                  onChange={(e) => setFormData({ ...formData, resolution_details: e.target.value })}
                />
              ) : (
                <p className="text-slate-300">{task.resolution_details || "Not specified"}</p>
              )}
            </div>
          )}

          {/* Comments */}
          <div className="card p-6">
            <h2 className="text-lg font-semibold mb-4">Comments</h2>
            <div className="space-y-3 mb-4">
              {comments.length === 0 && <p className="text-slate-400 text-sm">No comments yet.</p>}
              {comments.map((comment) => (
                <div key={comment.id} className="rounded-lg border border-white/10 bg-slate-900/50 p-4">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="font-medium text-slate-200">{comment.author_email}</span>
                    <span className="text-xs text-slate-400">{new Date(comment.created_at).toLocaleString()}</span>
                  </div>
                  <p className="text-slate-300">{comment.content}</p>
                </div>
              ))}
            </div>
            {editable && (
              <form onSubmit={addComment} className="space-y-3">
                <textarea
                  className="input w-full h-20 resize-none"
                  value={commentDraft}
                  onChange={(e) => setCommentDraft(e.target.value)}
                  placeholder="Add a comment..."
                />
                <button type="submit" className="btn-primary w-full">
                  Post Comment
                </button>
              </form>
            )}
          </div>
        </div>

        {/* Sidebar */}
        <div className="space-y-6">
          {/* Status */}
          <div className="card p-6">
            <h3 className="text-sm font-semibold text-slate-400 mb-3">Status</h3>
            {isEditing ? (
              <select
                className="input w-full"
                value={formData.status ?? task.status}
                onChange={(e) => setFormData({ ...formData, status: e.target.value })}
              >
                {statuses.map((status) => (
                  <option key={status.id} value={status.key}>
                    {status.label}
                  </option>
                ))}
              </select>
            ) : (
              <div className="inline-flex rounded-md px-3 py-2 text-sm font-semibold" style={{ background: `var(--status-color)` }}>
                {statusLabel(task.status, statuses)}
              </div>
            )}
          </div>

          {/* Assignee */}
          <div className="card p-6">
            <h3 className="text-sm font-semibold text-slate-400 mb-3">Assignee</h3>
            {isEditing ? (
              <select
                className="input w-full"
                value={formData.assignee_id ?? task.assignee_id ?? ""}
                onChange={(e) => setFormData({ ...formData, assignee_id: e.target.value || null })}
              >
                <option value="">Unassigned</option>
                {members.map((member) => (
                  <option key={member.user_id} value={member.user_id}>
                    {member.email}
                  </option>
                ))}
              </select>
            ) : (
              <p className="text-slate-300">
                {members.find((m) => m.user_id === task.assignee_id)?.email ?? "Unassigned"}
              </p>
            )}
          </div>

          {/* Due Date */}
          <div className="card p-6">
            <h3 className="text-sm font-semibold text-slate-400 mb-3">Due Date</h3>
            {isEditing ? (
              <input
                type="date"
                className="input w-full"
                value={formData.due_date ?? task.due_date ?? ""}
                onChange={(e) => setFormData({ ...formData, due_date: e.target.value || null })}
              />
            ) : (
              <p className="text-slate-300">{task.due_date || "Not set"}</p>
            )}
          </div>

          {/* Version */}
          <div className="card p-6">
            <h3 className="text-sm font-semibold text-slate-400 mb-3">Version</h3>
            {isEditing ? (
              <input
                type="text"
                className="input w-full"
                value={formData.version_tag ?? task.version_tag ?? ""}
                onChange={(e) => setFormData({ ...formData, version_tag: e.target.value || null })}
              />
            ) : (
              <p className="text-slate-300">{task.version_tag || "Not set"}</p>
            )}
          </div>

          {/* Fix Version */}
          {(task.fix_version || isEditing) && (
            <div className="card p-6">
              <h3 className="text-sm font-semibold text-slate-400 mb-3">Fix Version</h3>
              {isEditing ? (
                <input
                  type="text"
                  className="input w-full"
                  value={formData.fix_version ?? task.fix_version ?? ""}
                  onChange={(e) => setFormData({ ...formData, fix_version: e.target.value || null })}
                />
              ) : (
                <p className="text-slate-300">{task.fix_version || "Not set"}</p>
              )}
            </div>
          )}

          {/* Created */}
          <div className="card p-6">
            <h3 className="text-sm font-semibold text-slate-400 mb-3">Created</h3>
            <p className="text-sm text-slate-300">{new Date(task.created_at).toLocaleString()}</p>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
