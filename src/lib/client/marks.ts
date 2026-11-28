// Keeping a board that holds its own working copy in step with fresh data from the server. Free of the browser, so it can be tested.

export interface Mark<S extends string = string> {
  status: S | null;
  by: string;
  at: string;
}

export interface MarkRow<S extends string = string> {
  email: string;
  status: S | null;
  by: string;
  at: string;
}

export function marksOf<S extends string>(rows: readonly MarkRow<S>[]): Record<string, Mark<S>> {
  return Object.fromEntries(rows.map((r) => [r.email, { status: r.status, by: r.by, at: r.at }]));
}

/**
 * The page was drawn again with fresh data. `before` is the server data of the draw before. A mark that is different now was
 * changed by someone else (or by us, already saved), so it is taken over. A person whose own tap is still being saved is left
 * alone, and so is everyone whose mark has not changed, so a tap that is still on its way is never undone by a refresh.
 */
export function takeServerMarks<S extends string>(before: Record<string, Mark<S>>, rows: readonly MarkRow<S>[], pending: ReadonlySet<string>): { server: Record<string, Mark<S>>; take: Record<string, Mark<S>> } {
  const server = marksOf(rows);
  const take: Record<string, Mark<S>> = {};
  for (const [email, m] of Object.entries(server)) {
    const p = before[email];
    const differs = !p || p.status !== m.status || p.at !== m.at;
    if (differs && !pending.has(email)) take[email] = m;
  }
  return { server, take };
}
