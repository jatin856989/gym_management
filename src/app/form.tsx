"use client";
import { startTransition, useActionState, useEffect, useRef, type ReactNode } from "react";
import type { FormState } from "../server/actions";
type Field = { name: string; label: string; type?: string; defaultValue?: string | number; inputMode?: "decimal" | "tel" | "numeric"; autoComplete?: string; accept?: string; hint?: string; options?: { value: string; label: string }[] };
export function ActionForm({ action, fields = [], hidden = {}, submit, quiet, children }: { action: (s: FormState, f: FormData) => Promise<FormState>; fields?: Field[]; hidden?: Record<string, string>; submit: string; quiet?: boolean; children?: ReactNode }) {
  const [state, run, pending] = useActionState(action, {}), form = useRef<HTMLFormElement>(null);
  // React clears a form after every action. Submitting by hand keeps what was typed when something needs fixing.
  useEffect(() => { if (state.ok) form.current?.reset(); }, [state]);
  return <form ref={form} action={run} onSubmit={(e) => { e.preventDefault(); const data = new FormData(e.currentTarget); startTransition(() => run(data)); }} className="space-y-3" noValidate>
    {Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
    {fields.map(({ name, label, options, hint, ...rest }) => { const error = state.fields?.[name], props = { name, className: "field", "aria-invalid": !!error, "aria-describedby": error ? `${name}-error` : undefined };
      return <label key={name} className="block text-sm font-medium">{label}{options ? <select {...props} defaultValue={rest.defaultValue}>{options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select> : <input {...props} {...rest} />}{hint && <span className="mt-1 block font-normal text-dim">{hint}</span>}{error && <span id={`${name}-error`} className="mt-1 block font-normal text-alert">{error}</span>}</label>; })}
    {children}<button className={`${quiet ? "btn-quiet" : "btn"} w-full`} disabled={pending}>{pending ? "Please wait..." : submit}</button>
    <p role="status" className={`text-sm empty:hidden ${state.error ? "text-alert" : "text-green"}`}>{state.error ?? state.ok}</p></form>;
}
