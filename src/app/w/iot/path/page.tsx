import Link from "@/components/link";
import { PathBoard } from "@/components/path/path-board";
import { ButtonLink, Empty, PageTitle, TrackChip } from "@/components/ui";
import { stepsFor } from "@/content/path";
import { currentWeek } from "@/content/schedule";
import { getTrack } from "@/content/tracks";
import { requireMember } from "@/lib/auth/session";
import { getPathProgress } from "@/lib/domain/path";
import { db, getSettings } from "@/lib/store";

export const metadata = { title: "Build path" };
export const dynamic = "force-dynamic";

export default async function PathPage() {
  const id = await requireMember();
  const team = id.team;
  if (!team) {
    return (
      <>
        <PageTitle title="Build path" />
        <Empty title="Join a team first" action={<ButtonLink href="/w/iot/team">Open Team</ButtonLink>}>Your build path follows your team’s track. Join or create a team to see it.</Empty>
      </>
    );
  }
  if (team.trackId == null) {
    return (
      <>
        <PageTitle title="Build path" />
        <Empty title="Pick your track first" action={<ButtonLink href="/w/iot/team">Open Team</ButtonLink>}>Every track has its own four-week path. Once your team has a track, the steps for it appear here.</Empty>
      </>
    );
  }
  const s = await db();
  const [settings, progress] = await Promise.all([getSettings(s), getPathProgress(s, team.id)]);
  const track = getTrack(team.trackId);
  return (
    <>
      <PageTitle
        title="Build path"
        actions={
          <Link href={track ? `/w/iot/workzone/bench?track=${track.id}` : "/w/iot/workzone/bench"} className="inline-flex h-10 items-center whitespace-nowrap rounded-lg border border-line-strong bg-paper-2 px-3.5 text-sm font-medium text-fg transition-colors hover:bg-paper-3">
            Open system wiring bench
          </Link>
        }
      >
        <span className="mr-2 inline-flex align-middle">{track ? <TrackChip trackId={track.id} /> : null}</span>
        Four weeks, one step at a time. Your whole team shares the ticks, so tick a step when your team has finished it.
      </PageTitle>
      <PathBoard weeks={stepsFor(team.trackId)} initialDone={Object.fromEntries(Object.entries(progress?.done ?? {}).map(([k, v]) => [k, { byName: v.byName, at: v.at }]))} currentWeek={currentWeek(settings.startDate)} />
    </>
  );
}
