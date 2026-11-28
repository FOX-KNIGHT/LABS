"use client";

import { Check, Copy, LoaderCircle } from "lucide-react";
import { createContext, startTransition, useActionState, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { FormState } from "@/lib/result";
import { btn, cn, type Size, type Variant } from "./styles";

type Action = (prev: FormState, fd: FormData) => Promise<FormState>;
/** `by` is the value of the button that sent the form, so only that button shows the spinner when a form has several. */
const FormCtx = createContext<{ pending: boolean; by: string | null }>({ pending: false, by: null });

/**
 * A form that runs a server action and shows the result under the fields.
 * It reads the fields itself instead of using the form's `action` prop, so what the person typed stays in place when the server says no.
 */
export function ActionForm({
  action,
  children,
  className,
  resetOnSuccess = false,
  showStatus = true,
  quiet = false,
}: {
  action: Action;
  children: ReactNode;
  className?: string;
  resetOnSuccess?: boolean;
  showStatus?: boolean;
  /** show errors only. For small edits in a list, where the changed row is the confirmation. */
  quiet?: boolean;
}) {
  const [state, dispatch, pending] = useActionState(action, null);
  const [by, setBy] = useState<string | null>(null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok && resetOnSuccess) ref.current?.reset();
  }, [state, resetOnSuccess]);
  return (
    <form
      ref={ref}
      className={className}
      onSubmit={(e) => {
        e.preventDefault();
        const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
        setBy(submitter?.value || null);
        const fd = new FormData(e.currentTarget, submitter);
        startTransition(() => dispatch(fd));
      }}
    >
      <FormCtx.Provider value={{ pending, by }}>{children}</FormCtx.Provider>
      {showStatus ? <Status state={quiet && state?.ok ? null : state} /> : null}
    </form>
  );
}

export function Status({ state }: { state: FormState }) {
  return (
    <div aria-live="polite" className="empty:hidden">
      {state ? (
        state.ok ? (
          state.message ? <p role="status" className="mt-3 rounded-lg bg-green/15 px-3 py-2 text-sm font-bold text-green-t">{state.message}</p> : null
        ) : (
          <p role="alert" className="mt-3 rounded-lg bg-red/15 px-3 py-2 text-sm font-bold text-red-t">{state.error}</p>
        )
      ) : null}
    </div>
  );
}

export function SubmitButton({
  children,
  pendingText = "Saving",
  variant = "primary",
  size = "md",
  name,
  value,
  confirm,
  className,
  disabled,
}: {
  children: ReactNode;
  pendingText?: string;
  variant?: Variant;
  size?: Size;
  name?: string;
  value?: string;
  /** Ask before a destructive action. */
  confirm?: string;
  className?: string;
  disabled?: boolean;
}) {
  const { pending, by } = useContext(FormCtx);
  // with several buttons in one form, only the one that was pressed shows the spinner
  const busy = pending && (value == null || by == null || by === value);
  return (
    <button
      type="submit"
      name={name}
      value={value}
      disabled={pending || disabled}
      className={btn(variant, size, className)}
      onClick={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
      }}
    >
      {busy ? <LoaderCircle aria-hidden className="h-4 w-4 animate-spin" /> : null}
      {busy ? pendingText : children}
    </button>
  );
}

/** A form with one hidden value and one button, for rows in a list. */
export function QuickForm({
  action,
  fields,
  children,
  variant = "ghost",
  size = "sm",
  confirm,
  className,
  buttonClassName,
  pendingText,
}: {
  action: Action;
  fields: Record<string, string>;
  children: ReactNode;
  variant?: Variant;
  size?: Size;
  confirm?: string;
  className?: string;
  buttonClassName?: string;
  pendingText?: string;
}) {
  return (
    <ActionForm action={action} className={className}>
      {Object.entries(fields).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <SubmitButton variant={variant} size={size} confirm={confirm} pendingText={pendingText} className={buttonClassName}>
        {children}
      </SubmitButton>
    </ActionForm>
  );
}

export function CopyButton({ text, label = "Copy", className }: { text: string; label?: string; className?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className={cn(btn("ghost", "sm"), className)}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
          setTimeout(() => setDone(false), 1800);
        } catch {
          window.prompt("Copy this:", text);
        }
      }}
    >
      {done ? <Check aria-hidden className="h-4 w-4 text-green-t" /> : <Copy aria-hidden className="h-4 w-4" />}
      {done ? "Copied" : label}
    </button>
  );
}

/** A select that sends its form as soon as the choice changes. */
export function AutoSelect({ name, defaultValue, label, children, className }: { name: string; defaultValue?: string; label: string; children: ReactNode; className?: string }) {
  const { pending } = useContext(FormCtx);
  return (
    <select name={name} defaultValue={defaultValue} aria-label={label} disabled={pending} className={cn("field h-10 w-auto min-w-0 py-0 text-sm", className)} onChange={(e) => e.currentTarget.form?.requestSubmit()}>
      {children}
    </select>
  );
}
