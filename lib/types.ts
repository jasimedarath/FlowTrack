export type Role = "owner" | "admin" | "member" | "viewer";
export type TaskStatus = "pending" | "in_progress" | "done" | "delayed";

export type Project = {
  id: string;
  name: string;
  description: string | null;
  owner_id: string;
  version: string | null;
  created_at: string;
};

export type ProjectMember = {
  project_id: string;
  user_id: string;
  role: Role;
};

export type Task = {
  id: string;
  project_id: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  assignee_id: string | null;
  due_date: string | null;
  version_tag: string | null;
  created_at: string;
};

export type Version = {
  id: string;
  project_id: string;
  tag: string;
  notes: string | null;
  created_at: string;
};

export type MemberWithEmail = ProjectMember & {
  email: string | null;
};

export const roles: Role[] = ["owner", "admin", "member", "viewer"];

export const statuses: { id: TaskStatus; label: string; color: string }[] = [
  { id: "pending", label: "Pending", color: "#a78bfa" },
  { id: "in_progress", label: "In Progress", color: "#60a5fa" },
  { id: "done", label: "Done", color: "#34d399" },
  { id: "delayed", label: "Delayed", color: "#fb7185" }
];
