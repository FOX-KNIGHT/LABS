"use client";

import { deleteMyAccountAction } from "@/actions/member";
import { ActionForm, SubmitButton } from "./forms";
import { Field } from "./ui";

/** Confirms account deletion by typing DELETE. */
export function DeleteAccount() {
  return (
    <ActionForm action={deleteMyAccountAction} className="mt-5 grid max-w-sm gap-4">
      <Field label="Type DELETE to confirm">
        <input name="confirm" required autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="DELETE" className="field font-mono" />
      </Field>
      <div>
        <SubmitButton variant="danger" pendingText="Deleting">
          Delete my account
        </SubmitButton>
      </div>
    </ActionForm>
  );
}
