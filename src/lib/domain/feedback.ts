// Minimal student feedback storage (1 document per member in `feedback`).
import { now } from "@/lib/ids";
import { ok, Rejected, type ActionResult } from "@/lib/result";
import type { Store } from "@/lib/store";
import { C, type StudentFeedback } from "@/lib/types";
import { cleanText } from "./common";

export async function saveFeedback(
  s: Store,
  email: string,
  input: { clarity: number; pace: number; support: number; comment: string },
): Promise<ActionResult> {
  const validRating = (n: number) => Number.isInteger(n) && n >= 1 && n <= 5;
  if (!validRating(input.clarity) || !validRating(input.pace) || !validRating(input.support)) {
    throw new Rejected("Choose a rating from 1 to 5 for each question.");
  }
  const comment = cleanText(input.comment, 1000);
  const doc: StudentFeedback = {
    id: email,
    email,
    clarity: input.clarity,
    pace: input.pace,
    support: input.support,
    comment,
    updatedAt: now(),
  };
  await s.set(C.feedback, email, doc);
  return ok("Thank you — your feedback was saved.");
}
