"use client";

import { useState } from "react";

/**
 * Ticked ids that the child changes here at once and that may also change elsewhere on the page (the «Сейчас» card).
 * Only what changed on the server is applied, so a tap that is still on its way is not undone.
 */
export function useDoneSet(serverIds: string[]) {
  const [done, setDone] = useState(() => new Set(serverIds));
  const [seen, setSeen] = useState(serverIds);
  if (seen.length !== serverIds.length || seen.some((id) => !serverIds.includes(id))) {
    const next = new Set(done);
    for (const id of serverIds) if (!seen.includes(id)) next.add(id);
    for (const id of seen) if (!serverIds.includes(id)) next.delete(id);
    setSeen(serverIds);
    setDone(next);
  }
  return [done, setDone] as const;
}
