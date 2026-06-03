import { type ClassValue, clsx } from "clsx";
import { statuses, type Task, type TaskStatus } from "@/lib/types";

export function cn(...values: ClassValue[]) {
  return clsx(values);
}

export function statusLabel(status: TaskStatus) {
  return statuses.find((item) => item.id === status)?.label ?? status;
}

export function countByStatus(tasks: Task[]) {
  return statuses.map((status) => ({
    name: status.label,
    status: status.id,
    value: tasks.filter((task) => task.status === status.id).length,
    fill: status.color
  }));
}

export function canEditTasks(role?: string | null) {
  return role === "owner" || role === "admin" || role === "member";
}

export function canManageProject(role?: string | null) {
  return role === "owner" || role === "admin";
}
