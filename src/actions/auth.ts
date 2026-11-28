"use server";

import { redirect } from "next/navigation";
import { EVENT_CODE_LENGTH, normCode } from "@/lib/ids";
import { rateLimit } from "@/lib/rate-limit";
import { fail, Rejected, type FormState } from "@/lib/result";
import { db } from "@/lib/store";
import { joinTeamByCode, selfCreateTeam } from "@/lib/domain/teams";
import { redeemHostCode } from "@/lib/domain/hosts";
import { redeemEventCode, requireMayJoin } from "@/lib/domain/join";
import { joiner, run, str } from "./util";

/** One box for every kind of code: 6 characters is a team code, 8 is the event code, 12 is a host invite. */
export async function joinWithCodeAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const code = normCode(str(fd, "code", 40));
  if (!code) return fail("Enter your code first.");
  let to = "/w/iot";
  const r = await run<unknown>(async () => {
    const person = await joiner();
    if (!rateLimit(`join:${person.email}`, 12, 60_000)) throw new Rejected("Too many tries. Wait a minute and try again.");
    const s = await db();
    if (code.length === 12) {
      const res = await redeemHostCode(s, person, code);
      if (!res) throw new Rejected("That invite code is not valid.");
      to = "/host";
      return res;
    }
    if (code.length === EVENT_CODE_LENGTH) {
      to = "/join";
      return redeemEventCode(s, person, code);
    }
    if (code.length === 6) {
      await requireMayJoin(s, person);
      const res = await joinTeamByCode(s, person, code);
      if (!res) throw new Rejected("No team has that code. Check it with your teammate.");
      return res;
    }
    throw new Rejected("A team code has 6 characters, the event code 8, and a host invite 12.");
  });
  if (r.ok) redirect(to);
  return r;
}

export async function createOwnTeamAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const name = str(fd, "name", 40);
  const r = await run(async () => {
    const person = await joiner();
    const s = await db();
    await requireMayJoin(s, person);
    return selfCreateTeam(s, person, name);
  });
  if (r.ok) redirect("/w/iot/team");
  return r;
}
