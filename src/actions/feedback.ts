"use server";

import { actionMember } from "@/lib/auth/session";
import { saveFeedback } from "@/lib/domain/feedback";
import type { FormState } from "@/lib/result";
import { db } from "@/lib/store";
import { num, run, str } from "./util";

export async function saveFeedbackAction(_prev: FormState, fd: FormData): Promise<FormState> {
  return run(async () => {
    const id = await actionMember();
    return saveFeedback(await db(), id.member.email, {
      clarity: num(fd, "clarity") ?? 0,
      pace: num(fd, "pace") ?? 0,
      support: num(fd, "support") ?? 0,
      comment: str(fd, "comment", 1000),
    });
  });
}
