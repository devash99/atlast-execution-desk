import Link from "next/link";

export default function NotFound() {
  return (
    <div className="max-w-xl">
      <h1 className="text-2xl font-bold tracking-tight">We couldn&apos;t find that</h1>
      <p className="mt-2 text-body">It may have been removed, or the link may be wrong.</p>
      <Link href="/" className="btn btn-primary mt-6">Go to the start page</Link>
    </div>
  );
}
