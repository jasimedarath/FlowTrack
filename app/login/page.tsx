"use client";

import { ArrowRight } from "lucide-react";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import { Logo } from "@/components/Logo";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";

export default function LoginPage() {
  const router = useRouter();
  const [isSignup, setIsSignup] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (data.user) router.replace("/dashboard");
    });
  }, [router]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setMessage("");
    const result = isSignup
      ? await supabase.auth.signUp({ email, password })
      : await supabase.auth.signInWithPassword({ email, password });
    setLoading(false);
    if (result.error) {
      setMessage(result.error.message);
      return;
    }
    router.replace("/dashboard");
  }

  return (
    <main className="grid min-h-screen place-items-center bg-surface px-4 text-slate-100">
      <section className="w-full max-w-md">
        <div className="mb-8 flex justify-center">
          <Logo />
        </div>
        <form onSubmit={submit} className="card space-y-5 p-6">
          <div>
            <h1 className="text-2xl font-semibold">{isSignup ? "Create account" : "Sign in"}</h1>
            {/* <p className="mt-2 text-sm text-muted">Email/password access backed by Supabase Auth.</p> */}
          </div>
          {!isSupabaseConfigured && (
            <div className="rounded-md border border-amber-400/30 bg-amber-400/10 p-3 text-sm text-amber-100">
              Add Supabase env vars before using authentication.
            </div>
          )}
          <label className="block space-y-2 text-sm">
            <span className="text-slate-300">Email</span>
            <input className="input" type="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
          </label>
          <label className="block space-y-2 text-sm">
            <span className="text-slate-300">Password</span>
            <input
              className="input"
              type="password"
              minLength={6}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
          </label>
          {message && <p className="text-sm text-rose-300">{message}</p>}
          <button className="btn-primary w-full" disabled={loading || !isSupabaseConfigured}>
            {loading ? "Working" : isSignup ? "Create account" : "Sign in"}
            <ArrowRight className="h-4 w-4" />
          </button>
          <button type="button" className="w-full text-sm text-muted hover:text-white" onClick={() => setIsSignup((value) => !value)}>
            {isSignup ? "Already have an account? Sign in" : "Need an account? Create one"}
          </button>
        </form>
      </section>
    </main>
  );
}
