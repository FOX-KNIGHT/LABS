"use client";

import { btn } from "@/components/styles";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto max-w-lg px-4 py-24 text-center">
      <h1 className="text-4xl">Something went wrong</h1>
      <p className="mt-3 text-muted">Your work is safe. Try again, and if it keeps happening tell an organiser what you were doing.</p>
      <button type="button" onClick={reset} className={btn("primary", "md", "mt-8")}>Try again</button>
    </div>
  );
}
