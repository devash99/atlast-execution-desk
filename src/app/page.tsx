import { connection } from "next/server";
import { checkSupabase, type HealthResult } from "@/lib/supabase/health";

function describe(result: HealthResult): string {
  switch (result.state) {
    case "connected":
      return "Connected. The Supabase Auth service responded.";
    case "not-configured":
      return "Not configured. Add the two Supabase environment variables.";
    case "failed":
      return `Connection failed. ${result.detail}`;
  }
}

export default async function SetupCheck() {
  await connection(); // run the check on every request, not at build time
  const result = await checkSupabase();

  return (
    <main className="mx-auto max-w-xl px-6 py-20">
      <h1 className="text-2xl font-semibold">ATLAST Execution Desk</h1>
      <p className="mt-1 text-slate-600">Setup check</p>
      <section className="mt-8 border-t border-slate-300 pt-4">
        <h2 className="text-sm font-semibold">Supabase connection</h2>
        <p className="mt-1" role="status">{describe(result)}</p>
      </section>
      <p className="mt-12 text-sm text-slate-600">
        Internship assignment prototype. Not an official ATLAST system. All data is synthetic.
      </p>
    </main>
  );
}
