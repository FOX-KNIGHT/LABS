import { requireHost } from "@/lib/auth/session";
import { HOST_LEVEL_HELP, HOST_LEVEL_LABEL } from "@/lib/types";
import { HostProfileEditor } from "@/components/account/profile-editor";
import { Avatar, Badge, PageTitle, Panel, fmtDateTime } from "@/components/ui";

export const metadata = { title: "My profile" };
export const dynamic = "force-dynamic";

export default async function HostAccountPage() {
  const { host } = await requireHost();
  return (
    <div className="space-y-6">
      <PageTitle eyebrow="Organiser Profile" title="Your host profile">
        Update the display name shown across replies, attendance, and lab reviews.
      </PageTitle>

      <Panel>
        <div className="mb-5 flex flex-wrap items-center gap-4 border-b border-line pb-5">
          <Avatar name={host.name} size={52} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-lg font-bold text-fg">{host.name}</p>
            <p className="truncate text-sm text-muted">{host.email}</p>
          </div>
          <Badge tone={host.level === "lead" ? "yellow" : host.level === "mentor" ? "blue" : "green"}>
            {HOST_LEVEL_LABEL[host.level]}
          </Badge>
        </div>

        <HostProfileEditor initialName={host.name} />

        <dl className="mt-6 grid gap-x-8 gap-y-3 border-t border-line pt-5 text-sm sm:grid-cols-2">
          <div>
            <dt className="font-bold text-soft">Role level</dt>
            <dd className="mt-0.5 text-muted">{HOST_LEVEL_LABEL[host.level]}</dd>
          </div>
          <div>
            <dt className="font-bold text-soft">Permissions</dt>
            <dd className="mt-0.5 text-muted">{HOST_LEVEL_HELP[host.level]}</dd>
          </div>
          <div>
            <dt className="font-bold text-soft">Added via</dt>
            <dd className="mt-0.5 text-muted">{host.via}</dd>
          </div>
          <div>
            <dt className="font-bold text-soft">Added on</dt>
            <dd className="mt-0.5 text-muted">{fmtDateTime(host.addedAt)}</dd>
          </div>
        </dl>
      </Panel>
    </div>
  );
}
