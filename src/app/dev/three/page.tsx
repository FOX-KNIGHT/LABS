// A workbench for the 3D models. Only available while AURIX_DEV_PAGES=1, so it never ships by accident.
import Link from "@/components/link";
import { notFound } from "next/navigation";
import { PART_IDS, PART_NAMES, isPartId, type Connections, type PartId } from "@/content/part-types";
import { getPart } from "@/content/parts";
import { checkWiring, isCheckable } from "@/lib/wiring";
import { DevViewer } from "./dev-viewer";

export const dynamic = "force-dynamic";
export const metadata = { title: "3D models (development)", robots: { index: false } };

type Params = Promise<Record<string, string | string[] | undefined>>;

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** A deliberately broken wiring: a power pin on GND, a signal pin on a flash pin, and an output on an input-only pin. */
function broken(partId: PartId, good: Connections): Connections {
  const out: Connections = { ...good };
  const pins = getPart(partId).pins;
  const power = pins.find((p) => p.role.startsWith("power"));
  const signals = pins.filter((p) => p.role !== "ground" && !p.role.startsWith("power") && p.role !== "none" && p.role !== "contact" && out[p.id]);
  if (power) out[power.id] = "GND";
  if (signals[0]) out[signals[0].id] = "GPIO6";
  if (signals[1]) out[signals[1].id] = "GPIO34";
  return out;
}

export default async function Page({ searchParams }: { searchParams: Params }) {
  if (process.env.AURIX_DEV_PAGES !== "1") notFound();
  const sp = await searchParams;
  const raw = one(sp.part);
  const partId: PartId = isPartId(raw) ? raw : "esp32";
  const mode = one(sp.mode) === "wiring" ? "wiring" : one(sp.mode) === "wrong" ? "wrong" : "part";
  const guide = getPart(partId);
  const example = guide.wiring[0];
  const checkable = isCheckable(partId) && !!example && partId !== "esp32";

  let wiring = null;
  if (mode !== "part" && checkable) {
    const connections = mode === "wrong" ? broken(partId, example.connections) : example.connections;
    const r = checkWiring(partId, connections, example.options);
    wiring = { connections, pinStatus: r.pinStatus };
  }
  const focus = one(sp.focus) ?? null;
  const hot = one(sp.hot) === "1";
  const active = one(sp.active) ?? null;
  const reveal = one(sp.reveal) === "1";
  const pickBoard = one(sp.pick) === "1";

  return (
    <main className="mx-auto max-w-5xl px-4 py-6">
      <h1 className="text-2xl">3D models</h1>
      <nav aria-label="Parts" className="mt-3 flex flex-wrap gap-1.5 text-sm">
        {PART_IDS.map((id) => (
          <Link key={id} href={`/dev/three?part=${id}&mode=${mode}`} className={id === partId ? "rounded-full bg-blue px-3 py-1 font-bold text-white" : "rounded-full border border-line px-3 py-1 text-soft hover:bg-fg/5"}>
            {id}
          </Link>
        ))}
      </nav>
      <p className="mt-3 flex flex-wrap gap-3 text-sm">
        {(["part", "wiring", "wrong"] as const).map((m) => (
          <Link key={m} href={`/dev/three?part=${partId}&mode=${m}`} className={m === mode ? "font-bold text-blue-t" : "text-muted underline"}>
            {m}
          </Link>
        ))}
        <span className="text-muted">{PART_NAMES[partId]}</span>
      </p>
      <div className="mt-4" data-testid="viewer">
        <DevViewer key={`${partId}-${mode}`} partId={partId} wiring={wiring} focus={focus} hot={hot} active={active} reveal={reveal} pickBoard={pickBoard} />
      </div>
    </main>
  );
}
