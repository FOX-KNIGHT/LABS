import { PublicShell } from "@/components/shell";
import { ButtonLink } from "@/components/ui";

export default function NotFound() {
  return (
    <PublicShell>
      <div className="mx-auto max-w-lg py-20 text-center">
        <h1 className="text-4xl">This page does not exist</h1>
        <p className="mt-3 text-muted">The link may be old, or the page may not be open to your account.</p>
        <div className="mt-8 flex justify-center">
          <ButtonLink href="/">Go to the front page</ButtonLink>
        </div>
      </div>
    </PublicShell>
  );
}
