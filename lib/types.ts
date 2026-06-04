export type Role = "owner" | "admin" | "member" | "viewer";
export type TaskStatus = string;

export type Project = {
  id: string;
  name: string;
  description: string | null;
  owner_id: string;
  version: string | null;
  project_key: string;
  next_task_number: number;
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
  task_key: string | null;
  task_number: number | null;
  task_type_key: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  assignee_id: string | null;
  due_date: string | null;
  version_tag: string | null;
  acceptance_criteria: string | null;
  fix_version: string | null;
  fix_information: string | null;
  resolution_details: string | null;
  root_cause: string | null;
  custom_fields: Record<string, any> | null;
  created_at: string;
};

export type ProjectTaskField = {
  id: string;
  project_id: string;
  key: string;
  label: string;
  field_type: string;
  required: boolean;
  options: string[] | null;
  position: number;
  created_at: string;
};

export type TaskComment = {
  id: string;
  task_id: string;
  author_email: string;
  content: string;
  created_at: string;
};

export type Version = {
  id: string;
  project_id: string;
  tag: string;
  notes: string | null;
  created_at: string;
};

export type ProjectStatus = {
  id: string;
  project_id: string;
  key: string;
  label: string;
  color: string;
  position: number;
  created_at: string;
};

export type ProjectTaskType = {
  id: string;
  project_id: string;
  key: string;
  label: string;
  color: string;
  position: number;
  created_at: string;
};

export type MemberWithEmail = ProjectMember & {
  email: string | null;
};

export const roles: Role[] = ["owner", "admin", "member", "viewer"];

export const defaultStatuses: { key: TaskStatus; label: string; color: string; position: number }[] = [
  { key: "pending", label: "Pending", color: "#a78bfa", position: 10 },
  { key: "in_progress", label: "In Progress", color: "#60a5fa", position: 20 },
  { key: "done", label: "Done", color: "#34d399", position: 30 },
  { key: "delayed", label: "Delayed", color: "#fb7185", position: 40 }
];

export const defaultTaskTypes: { key: string; label: string; color: string; position: number }[] = [
  { key: "story", label: "Story", color: "#60a5fa", position: 10 },
  { key: "defect", label: "Defect", color: "#fb7185", position: 20 },
  { key: "epic", label: "Epic", color: "#a78bfa", position: 30 },
  { key: "technical_task", label: "Technical Task", color: "#34d399", position: 40 },
  { key: "review_task", label: "Review Task", color: "#fbbf24", position: 50 }
];
