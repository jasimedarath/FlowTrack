import { type ClassValue, clsx } from "clsx";
import { defaultStatuses, defaultTaskTypes, type ProjectStatus, type ProjectTaskType, type Task, type TaskStatus } from "@/lib/types";

export function cn(...values: ClassValue[]) {
  return clsx(values);
}

export function statusLabel(status: TaskStatus, statuses: ProjectStatus[] = []) {
  return statuses.find((item) => item.key === status)?.label ?? defaultStatuses.find((item) => item.key === status)?.label ?? status;
}

export function taskTypeLabel(typeKey: string, taskTypes: ProjectTaskType[] = []) {
  return taskTypes.find((item) => item.key === typeKey)?.label ?? defaultTaskTypes.find((item) => item.key === typeKey)?.label ?? typeKey;
}

export function taskTypeColor(typeKey: string, taskTypes: ProjectTaskType[] = []) {
  return taskTypes.find((item) => item.key === typeKey)?.color ?? defaultTaskTypes.find((item) => item.key === typeKey)?.color ?? "#94a3b8";
}

export function countByStatus(tasks: Task[], statuses: ProjectStatus[] = []) {
  const statusDefs =
    statuses.length > 0
      ? statuses
      : defaultStatuses.map((status) => ({
          id: status.key,
          project_id: "",
          key: status.key,
          label: status.label,
          color: status.color,
          position: status.position,
          created_at: ""
        }));
  const known = new Set(statusDefs.map((status) => status.key));
  const unknown = Array.from(new Set(tasks.map((task) => task.status).filter((status) => !known.has(status))));
  return [
    ...statusDefs.map((status) => ({
    name: status.label,
      status: status.key,
      value: tasks.filter((task) => task.status === status.key).length,
    fill: status.color
    })),
    ...unknown.map((status) => ({
      name: status,
      status,
      value: tasks.filter((task) => task.status === status).length,
      fill: "#94a3b8"
    }))
  ];
}

export function canEditTasks(role?: string | null) {
  return role === "owner" || role === "admin" || role === "member";
}

export function canManageProject(role?: string | null) {
  return role === "owner" || role === "admin";
}
