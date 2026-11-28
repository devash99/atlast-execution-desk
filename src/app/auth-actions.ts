"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { supabaseEnv } from "@/lib/supabase/env";

export type LoginState = { error?: string; email?: string };

const Credentials = z.object({
  email: z.string().trim().pipe(z.email()),
  password: z.string().min(1).max(200),
});

export async function signIn(_previous: LoginState, formData: FormData): Promise<LoginState> {
  const email = String(formData.get("email") ?? "");
  const parsed = Credentials.safeParse({ email, password: String(formData.get("password") ?? "") });
  if (!parsed.success) return { email, error: "Enter your email address and password." };
  if (!supabaseEnv()) return { email, error: "Login is not set up on this server yet." };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    const wrongDetails = error.code === "invalid_credentials";
    return {
      email,
      error: wrongDetails
        ? "The email or password is incorrect."
        : "We couldn't sign you in just now. Wait a moment, then try again.",
    };
  }
  redirect("/");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
