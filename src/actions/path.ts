"use server";

import { actionMember, actorOf } from "@/lib/auth/session";
import { fail, guard, type FormState } from "@/lib/result";
import { db } from "@/lib/store";
import { setStep } from "@/lib/domain/path";
import { flag, str } from "./util";

// No page refresh here: the build path keeps its own state, so a tick feels instant.
export async function toggleStepAction(_prev: FormState, fd: FormData): Promise<FormState> {
  return guard(async () => {
    const id = await actionMember();
    if (!id.team) return fail("Join a team first.");
    return setStep(await db(), actorOf(id), id.team.id, str(fd, "step", 40), flag(fd, "done"));
  });
}
