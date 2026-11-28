import { redirect } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";
import { createClient } from "./supabase/server";

export type Role = "admin" | "coordinator" | "member";
export type Viewer = { personId: string; name: string; role: Role };

export const ROLE_LABEL: Record<Role, string> = {
  admin: "Founder",
  coordinator: "Coordinator",
  member: "Team member",
};

export const isStaff = (role: Role) => role === "admin" || role === "coordinator";

export type ViewerResult =
  | { state: "signed-out" }
  | { state: "no-access" } // valid login that is not linked to an active person
  | { state: "ok"; viewer: Viewer };

/** Reads the signed-in user and their role from the database, never from anything the browser sends. */
export const getViewer = cache(async (): Promise<ViewerResult> => {
  await connection(); // always decided per request, never while building
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const userId = auth?.claims?.sub;
  if (!userId) return { state: "signed-out" };

  const { data, error } = await supabase
    .from("people")
    .select("id, full_name, app_role, is_active")
    .eq("auth_user_id", userId)
    .maybeSingle();
  if (error) throw new Error("Your account could not be checked.");
  if (!data || !data.is_active || !data.app_role) return { state: "no-access" };

  return { state: "ok", viewer: { personId: data.id, name: data.full_name, role: data.app_role as Role } };
});

export async function requireViewer(): Promise<Viewer> {
  const result = await getViewer();
  if (result.state === "signed-out") redirect("/login");
  if (result.state === "no-access") redirect("/login?reason=no-access");
  return result.viewer;
}

export const homeFor = (role: Role) => (isStaff(role) ? "/meetings" : "/my-tasks");
