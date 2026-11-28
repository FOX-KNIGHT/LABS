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
      <PageTitle eyebrow="Offline Lab Cache" title="Saved guides">Every part guide, with its 3D model, pinout, wiring check, starter code and Try it simulation. This page opens with no connection once it is saved on your device.</PageTitle>
      <SaveOffline />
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
