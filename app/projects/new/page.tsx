"use client";

import { Save } from "lucide-react";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { supabase } from "@/lib/supabase";

export default function NewProjectPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [version, setVersion] = useState("v1.0");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError("");
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) {
      router.replace("/login");
      return;
    }
    const { data, error: insertError } = await supabase.rpc("create_project", {
      project_name: name,
      project_description: description,
      initial_version: version
    });
    if (insertError) {
      setError(`${insertError.message} Signed in as: ${userData.user.id}`);
      setLoading(false);
      return;
    }
    router.push(`/projects/${data}`);
  }

  return (
    <AppShell>
      <div className="mx-auto max-w-2xl">
        <h1 className="text-3xl font-semibold">Create project</h1>
        <form onSubmit={submit} className="card mt-6 space-y-5 p-6">
          <label className="block space-y-2 text-sm">
            <span className="text-slate-300">Name</span>
            <input className="input" value={name} onChange={(event) => setName(event.target.value)} required />
          </label>
          <label className="block space-y-2 text-sm">
            <span className="text-slate-300">Description</span>
            <textarea className="input min-h-28" value={description} onChange={(event) => setDescription(event.target.value)} />
          </label>
          <label className="block space-y-2 text-sm">
            <span className="text-slate-300">Initial version</span>
            <input className="input" value={version} onChange={(event) => setVersion(event.target.value)} required />
          </label>
          {error && <p className="text-sm text-rose-300">{error}</p>}
          <button className="btn-primary" disabled={loading}>
            <Save className="h-4 w-4" />
            Create Project
          </button>
        </form>
      </div>
    </AppShell>
  );
}
