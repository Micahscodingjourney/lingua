"use client";

import { useEffect } from "react";

/**
 * Shown once an account is deleted: what this phone still keeps of it goes
 * too. Everything kept per account is stored as lingua:<what>:<account label>,
 * with the label middleware.ts puts in a cookie.
 */
export function ForgetPhone() {
  useEffect(() => {
    const label = /(?:^|; )lingua-learner=([\w-]+)/.exec(document.cookie)?.[1];
    if (!label) return;
    for (const key of Object.keys(localStorage)) if (key.startsWith("lingua:") && key.endsWith(`:${label}`)) localStorage.removeItem(key);
  }, []);
  return null;
}
