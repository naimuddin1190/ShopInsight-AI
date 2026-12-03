"use client";

import { createContext, useContext } from "react";
import type { Me, Meta } from "@/lib/api";

/** Who is signed in, and the reference data every page needs. Set once by the gate. */
export const SessionContext = createContext<{ me: Me; meta: Meta; google: string; refresh: () => Promise<void> } | null>(null);

export function useSession() {
  const s = useContext(SessionContext);
  if (!s) throw new Error("useSession outside the gate");
  return s;
}
