import { CATEGORY_LABEL, PARTS } from "@/content/parts";
import { tracksUsing } from "@/content/tracks";
import { PartCard } from "@/components/part-thumb";
import { SaveOffline } from "@/components/offline";
import { PageTitle, SectionTitle } from "@/components/ui";

const GRID = "grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4";

export default function SavedHome() {
  const cats = Array.from(new Set(PARTS.map((p) => p.category)));
  return (
    <>
      <PageTitle eyebrow="Offline Lab Cache" title="Saved guides">Every part guide, 3D multi-component bench, resistor calculator, and Try it simulator opens offline once saved on this device.</PageTitle>
      <SaveOffline />

      <div className="bento-bay ticks mt-6 flex flex-wrap items-center justify-between gap-4 border-t-2 border-t-blue p-4 sm:p-5">
        <div className="min-w-0">
          <h2 className="font-sans text-base font-bold text-fg">Offline 3D bench &amp; resistor tools</h2>
          <p className="mt-0.5 max-w-2xl text-sm text-muted">Connect multiple sensors in 3D, test pin conflicts, and verify voltage dividers even with zero internet connection.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a href="/saved/bench" className="plate inline-flex h-10 shrink-0 items-center rounded-lg border border-accent bg-accent px-4 text-sm font-medium text-accent-ink transition-colors hover:bg-accent-hi">
            Open offline 3D bench
          </a>
          <a href="/saved/sih-27" className="plate inline-flex h-10 shrink-0 items-center rounded-lg border border-line bg-paper-2 px-4 text-sm font-medium text-fg transition-colors hover:border-line-strong hover:bg-paper-3">
            Open SIH&apos;27 plan
          </a>
        </div>
      </div>
      {cats.map((c) => (
        <section key={c} aria-labelledby={`cat-${c}`} className="mt-10">
          <SectionTitle title={CATEGORY_LABEL[c]} id={`cat-${c}`} />
          <ul className={GRID}>
            {PARTS.filter((p) => p.category === c).map((p) => {
              const tracks = tracksUsing(p.id);
              return (
                <li key={p.id}>
                  <PartCard href={`/saved/${p.id}`} hard partId={p.id} name={p.name} tagline={p.tagline} note={tracks.length === 6 ? "All six tracks" : tracks.length > 0 ? `Track ${tracks.map((t) => t.id).join(", ")}` : "Shared lab item"} />
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </>
  );
}
