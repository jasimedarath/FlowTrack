"use client";

import { LogOut, Plus, FolderKanban } from "lucide-react";
import Link from "next/link";
import { ReactNode, useEffect, useState } from "react";
import { Logo } from "@/components/Logo";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import type { Project } from "@/lib/types";

export function AppShell({ children }: { children: ReactNode }) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [email, setEmail] = useState("");
  const [pathname, setPathname] = useState("");

  useEffect(() => {
    function updatePathname() {
      setPathname(window.location.pathname);
    }

    setPathname(window.location.pathname);
    supabase.auth.getUser().then(({ data }) => {
      if (!data.user) {
        window.location.replace("/login");
        return;
      }
      setEmail(data.user.email ?? "");
      supabase
        .from("projects")
        .select("*")
        .order("created_at", { ascending: false })
        .then(({ data: rows }) => setProjects((rows as Project[]) ?? []));
    });

    const originalPushState = window.history.pushState;
    const originalReplaceState = window.history.replaceState;

    window.history.pushState = function (...args) {
      const result = originalPushState.apply(this, args as any);
      window.dispatchEvent(new Event("locationchange"));
      return result;
    };

    window.history.replaceState = function (...args) {
      const result = originalReplaceState.apply(this, args as any);
      window.dispatchEvent(new Event("locationchange"));
      return result;
    };

    window.addEventListener("popstate", updatePathname);
    window.addEventListener("locationchange", updatePathname);

    return () => {
      window.history.pushState = originalPushState;
      window.history.replaceState = originalReplaceState;
      window.removeEventListener("popstate", updatePathname);
      window.removeEventListener("locationchange", updatePathname);
    };
  }, []);

  async function logout() {
    await supabase.auth.signOut();
    window.location.replace("/login");
  }

  return (
    <div className="min-h-screen bg-surface text-slate-100">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-72 border-r border-white/10 bg-slate-950/80 px-4 py-5 backdrop-blur lg:block">
        <Logo />
        <nav className="mt-8 space-y-2">
          <Link className={navClass(pathname === "/dashboard")} href="/dashboard">
            <FolderKanban className="h-4 w-4" />
            Dashboard
          </Link>
          <Link className={navClass(pathname === "/projects/new")} href="/projects/new">
            <Plus className="h-4 w-4" />
            New Project
          </Link>
        </nav>
        <div className="mt-8">
          <div className="mb-3 px-2 text-xs font-medium uppercase text-muted">Projects</div>
          <div className="space-y-1">
            {projects.map((project) => (
              <Link
                key={project.id}
                href={`/projects/${project.id}`}
                className={cn(
                  "block truncate rounded-md px-3 py-2 text-sm text-slate-300 transition hover:bg-white/8 hover:text-white",
                  pathname === `/projects/${project.id}` && "bg-white/10 text-white"
                )}
              >
                {project.name}
              </Link>
            ))}
          </div>
        </div>
      </aside>
      <div className="lg:pl-72">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-white/10 bg-surface/90 px-4 backdrop-blur lg:px-8">
          <div className="lg:hidden">
            <Logo compact />
          </div>
          <div className="hidden text-sm text-muted lg:block">Project flow, version focus, team accountability.</div>
          <div className="flex items-center gap-3">
            <div className="hidden max-w-56 truncate text-sm text-slate-300 sm:block">{email}</div>
            <div className="grid h-9 w-9 place-items-center rounded-full bg-gradient-to-br from-indigo-500 to-violet-500 text-sm font-semibold">
              {email.slice(0, 1).toUpperCase() || "F"}
            </div>
            <button
              onClick={logout}
              className="rounded-md border border-white/10 p-2 text-slate-300 transition hover:bg-white/10 hover:text-white"
              title="Log out"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </header>
        <main className="px-4 py-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}

function navClass(active: boolean) {
  return cn(
    "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium text-slate-300 transition hover:bg-white/8 hover:text-white",
    active && "bg-white/10 text-white"
  );
}
