import Link from "@/components/link";
import { requireMember } from "@/lib/auth/session";
import { contactEmail } from "@/lib/env";
import { MemberProfileEditor } from "@/components/account/profile-editor";
import { DeleteAccount } from "@/components/delete-account";
import { Avatar, PageTitle, Panel, SectionTitle, fmtDateTime } from "@/components/ui";

export const metadata = { title: "Your account" };
export const dynamic = "force-dynamic";

export default async function AccountPage() {
  const { member, team } = await requireMember();
  const rows: [string, string][] = [
    ["Name", member.name],
    ["Email", member.email],
    ...(member.regNo ? ([["Registration number", member.regNo]] as [string, string][]) : []),
    ...(member.branch ? ([["Branch", member.branch]] as [string, string][]) : []),
    ["Team", team?.name ?? "Not in a team"],
    ...(team?.roles[member.email] ? ([["Team role", team.roles[member.email]]] as [string, string][]) : []),
    ["Joined", fmtDateTime(member.createdAt)],
  ];
  return (
    <>
      <PageTitle eyebrow="Profile & Privacy" title="Your account">Edit your lab details, or review what AURIX stores about you.</PageTitle>

      <Panel>
        <div className="mb-5 flex items-center gap-4 border-b border-line pb-5">
          <Avatar name={member.name} size={52} />
          <div className="min-w-0">
            <p className="truncate text-lg font-bold">{member.name}</p>
            <p className="truncate text-sm text-muted">{member.email}</p>
          </div>
        </div>

        <MemberProfileEditor
          initialName={member.name}
          initialRegNo={member.regNo}
          initialBranch={member.branch}
          hasTeam={!!team}
          initialRole={team?.roles[member.email] ?? ""}
        />

        <dl className="mt-6 grid gap-x-8 gap-y-3 border-t border-line pt-5 text-sm sm:grid-cols-2">
          {rows.map(([k, v]) => (
            <div key={k}>
              <dt className="font-bold text-soft">{k}</dt>
              <dd className="mt-0.5 break-words text-muted">{v}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-5 text-sm leading-relaxed text-muted">
          This comes from your Google sign-in and from the organisers&apos; list. Read the{" "}
          <Link className="font-bold text-blue-t underline-offset-2 hover:underline" href="/privacy">privacy notice</Link> and the{" "}
          <Link className="font-bold text-blue-t underline-offset-2 hover:underline" href="/terms">terms</Link>.
          {contactEmail ? (
            <>
              {" "}
              To correct something, write to <a className="font-bold text-blue-t underline-offset-2 hover:underline" href={`mailto:${contactEmail}`}>{contactEmail}</a>.
            </>
          ) : null}
        </p>
      </Panel>

      <SectionTitle title="Delete my account">This cannot be undone.</SectionTitle>
      <Panel tone="red">
        <h3 className="font-sans text-base font-bold">What happens</h3>
        <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-soft">
          <li>Your profile (name, email, registration number, branch, photo) and your place in the team are removed.</li>
          <li>Your attendance marks, viva mark and scan counts are removed.</li>
          <li>Your Google sign-in record is removed from AURIX, and you are signed out on this device.</li>
          <li>
            What you wrote in your team&apos;s doubts and submissions, and the ticks you made on the build path, stay with the team. Your name on them becomes &ldquo;Former member&rdquo;.
          </li>
          <li>Lines that organisers wrote about you in their own log may still carry your name. Write to the organisers and they will remove them.</li>
          {team ? <li>Your team and its parts are not affected. The organisers still hold the team responsible for its kit.</li> : null}
        </ul>
        <p className="mt-3 text-sm leading-relaxed text-muted">To join again you would use the event code, as a new participant.</p>
        <DeleteAccount />
      </Panel>
    </>
  );
}
