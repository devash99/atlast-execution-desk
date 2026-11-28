import Link from "next/link";

export function NoPermission() {
  return (
    <div className="max-w-xl">
      <h1 className="text-2xl font-bold tracking-tight">You don&apos;t have access to this page</h1>
      <p className="mt-2 text-body">Meetings and full notes are open to the founder and coordinator only.</p>
      <Link href="/my-tasks" className="btn btn-primary mt-6">Go to My Tasks</Link>
    </div>
  );
}
