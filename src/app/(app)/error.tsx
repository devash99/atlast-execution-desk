"use client";

export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
  return (
    <div role="alert" className="max-w-xl">
      <h1 className="text-2xl font-bold tracking-tight">This page couldn&apos;t load</h1>
      <p className="mt-2 text-body">The data may be temporarily unavailable. Try again in a moment.</p>
      <button type="button" className="btn btn-primary mt-6" onClick={() => retry()}>Try again</button>
    </div>
  );
}
