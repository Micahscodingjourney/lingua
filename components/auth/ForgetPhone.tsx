"use client";

import { useEffect } from "react";
import { learnerTag } from "@/lib/learnerTag";

/**
 * Shown once an account is deleted: what this phone still keeps of it goes
 * too. Everything kept per account is stored as lingua:<what>:<learnerTag()>.
 */
export function ForgetPhone() {
  useEffect(() => {
    const mine = `:${learnerTag()}`;
    for (const key of Object.keys(localStorage)) if (key.startsWith("lingua:") && key.endsWith(mine)) localStorage.removeItem(key);
  }, []);
  return null;
}
