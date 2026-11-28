import type { Metadata } from "next";
import { PublicShell } from "@/components/shell";
import { ButtonLink } from "@/components/ui";
import { resetLabel } from "@/lib/quota-time";

// Where people land when the database's daily allowance is used up. It must never read the database: that is the thing that is resting.
export const metadata: Metadata = { title: "Resting for now" };
export const dynamic = "force-dynamic";

export default function Resting() {
  return (
    <PublicShell>
      <div className="mx-auto max-w-lg py-20 text-center">
        <h1 className="text-4xl">AURIX is resting for now</h1>
        <p className="mt-4 text-muted">The platform has reached its daily limit. It starts again by itself at {resetLabel().text}.</p>
        <p className="mt-3 text-muted">Everything your team saved is safe, and the part guides under Saved still open.</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <ButtonLink href="/saved">Open the saved guides</ButtonLink>
          {/* /w/iot sends members to their home, hosts to the host console and anyone else to sign in */}
          <ButtonLink href="/w/iot" variant="soft">
            Try again
          </ButtonLink>
        </div>
      </div>
    </PublicShell>
  );
}
