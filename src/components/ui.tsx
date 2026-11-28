// Presentational building blocks. No client state, safe in server and client components.
import Link from "@/components/link";
import type { ComponentProps, ReactNode } from "react";
import { familyOfTrack, getTrack } from "@/content/tracks";
import { cn, btn, TONE, type Size, type Tone, type Variant } from "./styles";

export { cn, btn, TONE };
export type { Tone };

export function ButtonLink({ href, variant, size, className, children, ...rest }: { href: string; variant?: Variant; size?: Size; className?: string; children: ReactNode } & Omit<ComponentProps<typeof Link>, "href" | "className">) {
  return (
    <Link href={href} className={btn(variant, size, className)} {...rest}>
      {children}
    </Link>
  );
}

/** Optional quiet metadata line above a view title (sentence case, body face, untracked). */
export function Eyebrow({ children, className }: { children: ReactNode; tone?: Tone; className?: string }) {
  return <p className={cn("text-sm font-medium text-muted", className)}>{children}</p>;
}

/** Page title with optional context subtitle and right-side actions. */
export function PageTitle({ title, eyebrow, children, actions }: { title: string; eyebrow?: string; children?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div className="min-w-0 max-w-2xl">
        {eyebrow ? <p className="mb-1.5 text-sm font-medium text-blue-t">{eyebrow}</p> : null}
        <h1 className="text-[2rem] leading-[1.06] sm:text-[2.65rem]">{title}</h1>
        {children ? <p className="mt-2.5 text-[15px] leading-relaxed text-muted sm:text-base">{children}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function SectionTitle({ title, eyebrow, children, actions, id }: { title: string; eyebrow?: string; children?: ReactNode; actions?: ReactNode; id?: string }) {
  return (
    <div id={id} className="mb-4 mt-12 flex scroll-mt-24 flex-wrap items-end justify-between gap-3 first:mt-0">
      <div className="min-w-0">
        {eyebrow ? <p className="mb-1 text-sm font-medium text-muted">{eyebrow}</p> : null}
        <h2 className="text-xl sm:text-2xl">{title}</h2>
        {children ? <p className="mt-1 text-sm leading-relaxed text-muted">{children}</p> : null}
      </div>
      {actions}
    </div>
  );
}

/** Clean tonal surface container following the Hallmark Surface Ladder (no blurred glow or nested borders). */
export function Panel({ children, className, tone, accent }: { children: ReactNode; className?: string; tone?: Tone; accent?: Tone }) {
  return (
    <div
      className={cn(
        "plate rounded-[10px] border bg-paper-2 p-4 sm:p-5",
        tone ? TONE[tone].border : "border-line",
        accent && TONE[accent].top,
        accent && "border-t-2",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function Badge({ tone = "neutral", children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-line px-2 py-0.5 text-xs font-medium", TONE[tone].soft, TONE[tone].text, className)}>
      {children}
    </span>
  );
}

/** A notice strip: the left accent bar carries meaning, the text carries the action. */
export function Notice({ tone = "blue", title, children, className }: { tone?: Tone; title?: string; children?: ReactNode; className?: string }) {
  return (
    <div className={cn("rounded-lg border border-line border-l-4 px-4 py-3.5", TONE[tone].soft, TONE[tone].bar, className)}>
      {title ? <p className={cn("font-medium", TONE[tone].text)}>{title}</p> : null}
      {children ? <div className="mt-0.5 text-sm leading-relaxed text-soft">{children}</div> : null}
    </div>
  );
}

export function Empty({ title, children, action, icon }: { title: string; children?: ReactNode; action?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-line-strong bg-paper-2/60 px-5 py-10 text-center">
      {icon ? <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-lg border border-line bg-paper-3 text-muted">{icon}</div> : null}
      <p className="font-medium text-fg">{title}</p>
      {children ? <p className="mx-auto mt-1.5 max-w-md text-sm leading-relaxed text-muted">{children}</p> : null}
      {action ? <div className="mt-4 flex justify-center">{action}</div> : null}
    </div>
  );
}

/** A labelled form control. Wrapping the input focuses it on label tap. */
export function Field({ label, hint, children, className }: { label: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <label className={cn("block", className)}>
      <span className="mb-1.5 block text-sm font-medium text-soft">{label}</span>
      {children}
      {hint ? <span className="mt-1.5 block text-xs leading-relaxed text-muted">{hint}</span> : null}
    </label>
  );
}

export function Check({ name, label, defaultChecked, help }: { name: string; label: string; defaultChecked?: boolean; help?: string }) {
  return (
    <label className="flex cursor-pointer items-start gap-3">
      <input type="checkbox" name={name} defaultChecked={defaultChecked} className="check mt-0.5" />
      <span>
        <span className="block text-[15px] font-medium text-fg">{label}</span>
        {help ? <span className="block text-sm leading-relaxed text-muted">{help}</span> : null}
      </span>
    </label>
  );
}

const AVATAR_TONES: Tone[] = ["blue", "red", "yellow", "green", "purple"];
export function Avatar({ name, size = 36 }: { name: string; size?: number }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) % 997;
  const tone = AVATAR_TONES[h % AVATAR_TONES.length];
  return (
    <span aria-hidden className={cn("inline-flex shrink-0 items-center justify-center rounded-full border border-line font-bold", TONE[tone].soft, TONE[tone].text)} style={{ width: size, height: size, fontSize: size * 0.38 }}>
      {initials || "?"}
    </span>
  );
}

/** Quantity as discrete indicator bars: filled squares mark issued stock alongside accessible numbers. */
export function Pips({ have, need }: { have: number; need: number }) {
  const total = Math.max(need, have, 1);
  const done = have >= need && need > 0;
  return (
    <span className="inline-flex items-center gap-2" title={`${have} of ${need}`}>
      <span aria-hidden className="inline-flex gap-1">
        {Array.from({ length: Math.min(total, 8) }, (_, i) => (
          <span key={i} className={cn("h-3 w-3 rounded-[2px] border", i < have ? (done ? "border-green bg-green" : "border-blue bg-blue") : "border-line bg-transparent")} />
        ))}
      </span>
      <span className="text-sm font-medium tabular-nums text-fg">
        {have}
        <span className="font-normal text-muted"> of {need}</span>
      </span>
    </span>
  );
}

/** A track identifier chip tinted cleanly to its kit family. */
export function TrackChip({ trackId, full = true }: { trackId: number | null | undefined; full?: boolean }) {
  const t = getTrack(trackId);
  if (!t) return <Badge>No track yet</Badge>;
  const tone = familyOfTrack(t.id).accent;
  return <Badge tone={tone}>{full ? `Track ${t.id}: ${t.name}` : `Track ${t.id}`}</Badge>;
}

/** Key metric block parted by hairlines on tonal surface, never stacked shadows. */
export function Stat({ label, value, hint, tone = "neutral" }: { label: string; value: ReactNode; hint?: string; tone?: Tone }) {
  return (
    <div className={cn("plate rounded-[10px] border border-line bg-paper-2 p-4", tone !== "neutral" && TONE[tone].top, tone !== "neutral" && "border-t-2")}>
      <p className="text-sm font-medium text-muted">{label}</p>
      <p className={cn("font-display mt-1.5 text-3xl font-bold tabular-nums", tone !== "neutral" && TONE[tone].text)}>{value}</p>
      {hint ? <p className="mt-1 text-xs leading-snug text-muted">{hint}</p> : null}
    </div>
  );
}

/** Link-based tabs synced to URL query state. */
export function Tabs({ tabs, current, base }: { tabs: { id: string; label: string; count?: number }[]; current: string; base: string }) {
  return (
    <nav aria-label="Sections" className="plate mb-7 flex gap-1 overflow-x-auto rounded-[10px] border border-line bg-paper-2 p-1">
      {tabs.map((t) => (
        <Link
          key={t.id}
          href={`${base}?tab=${t.id}`}
          scroll={false}
          aria-current={t.id === current ? "page" : undefined}
          className={cn(
            "flex min-h-10 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-md px-3.5 text-sm font-medium transition-colors",
            t.id === current ? "plate border border-line-strong bg-paper text-fg" : "border border-transparent text-muted hover:bg-paper-3 hover:text-fg",
          )}
        >
          {t.label}
          {t.count ? <span className={cn("rounded px-1.5 py-0.5 text-xs tabular-nums", t.id === current ? "bg-accent/15 text-blue-t" : "bg-fg/10")}>{t.count}</span> : null}
        </Link>
      ))}
    </nav>
  );
}

export function fmtDateTime(iso: string | null | undefined): string {
  if (!iso) return "";
  return new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" });
}

export function timeAgo(iso: string | null | undefined): string {
  if (!iso) return "never";
  const s = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return "just now";
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} hr ago`;
  return `${Math.floor(h / 24)} d ago`;
}
