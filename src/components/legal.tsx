import type { ReactNode } from "react";
import { LEGAL_UPDATED } from "@/content/legal";
import { contactEmail } from "@/lib/env";

/** Long-form documentation and legal wrapper with comfortable prose measure. */
export function LegalPage({ title, intro, children }: { title: string; intro: ReactNode; children: ReactNode }) {
  return (
    <article className="mx-auto max-w-2xl py-10 sm:py-16">
      <header className="border-b border-line pb-6">
        <p className="mb-1.5 text-sm font-medium text-blue-t">GDGoC ITER Legal</p>
        <h1 className="text-4xl sm:text-5xl">{title}</h1>
        <p className="mt-2 text-sm text-muted">Last updated {LEGAL_UPDATED}</p>
        <p className="mt-5 text-lg leading-relaxed text-soft">{intro}</p>
      </header>
      <div className="mt-4 space-y-9">{children}</div>
    </article>
  );
}

export function LegalSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3 pt-6 text-[15px] leading-relaxed text-soft [&_a]:font-medium [&_a]:text-blue-t [&_a]:underline-offset-4 hover:[&_a]:underline [&_li]:pl-1 [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-5">
      <h2 className="font-sans text-xl font-bold text-fg">{title}</h2>
      {children}
    </section>
  );
}

/** Organiser email link when configured. */
export function ContactLink({ fallback = "the organisers" }: { fallback?: string }) {
  return contactEmail ? <a href={`mailto:${contactEmail}`}>{contactEmail}</a> : <>{fallback}</>;
}
