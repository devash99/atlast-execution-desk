import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Disclaimer } from "@/components/disclaimer";
import { supabaseEnv } from "@/lib/supabase/env";
import { getViewer, homeFor } from "@/lib/viewer";
import { signOut } from "../auth-actions";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in | Execution Desk" };

export default async function LoginPage() {
  await connection();
  const result = supabaseEnv() ? await getViewer() : null;
  if (result?.state === "ok") redirect(homeFor(result.viewer.role));

  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
      <main className="flex flex-col justify-center px-6 py-12 sm:px-12 lg:order-2">
        <div className="mx-auto w-full max-w-sm">
          <h1 className="text-3xl font-bold tracking-tight">Execution Desk</h1>
          <p className="mt-2 text-body">Sign in with the account you were given.</p>
          {result?.state === "no-access" ? (
            <div className="mt-8 space-y-4">
              <p role="alert" className="notice-error">This account doesn&apos;t have access to Execution Desk.</p>
              <form action={signOut}><button className="btn btn-quiet">Sign out</button></form>
            </div>
          ) : (
            <LoginForm />
          )}
          <div className="mt-10 border-t border-line pt-4"><Disclaimer /></div>
        </div>
      </main>
      <aside className="hidden flex-col justify-center border-r border-line bg-side px-14 lg:order-1 lg:flex">
        <div className="max-w-lg">
          <h2 className="text-2xl font-bold leading-snug tracking-tight">Every task from a meeting links back to the sentence it came from.</h2>
          <figure className="mt-8 rounded-lg border border-line bg-surface p-6">
            <blockquote className="border-l-2 border-mark-line pl-4 text-lg leading-relaxed">
              <mark className="bg-mark px-1 text-ink">Karthik will place the fabrication order once the design is approved.</mark>
            </blockquote>
            <figcaption className="mt-4 text-sm text-muted">From a made-up sample meeting, Prototype integration review.</figcaption>
          </figure>
        </div>
      </aside>
    </div>
  );
}
