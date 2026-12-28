import { requireMember } from "@/lib/auth/session";
import { PageTitle } from "@/components/ui";
import { CircuitIdeaPanel, CodeExplainerPanel, DebugCoachPanel, ErrorExplainerPanel } from "@/components/studio/learning-help-ui";

export const metadata = { title: "Help & debug lab" };
export const dynamic = "force-dynamic";

export default async function HelpPage() {
  const { team } = await requireMember();
  return (
    <div className="space-y-6 pb-8">
      <PageTitle eyebrow="Learning help" title="Help & debug lab">
        Rules answer common errors and pin lookups instantly with zero AI calls. Live helpers run on the server and keep personal details out of prompts.
      </PageTitle>
      <div className="grid gap-5 lg:grid-cols-2">
        <ErrorExplainerPanel />
        <DebugCoachPanel />
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <CodeExplainerPanel />
        <CircuitIdeaPanel trackId={team?.trackId ?? null} />
      </div>
    </div>
  );
}
