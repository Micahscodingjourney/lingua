import type { ReactNode } from "react";

/** An English scene with something standing where the Japanese goes. */
export function Scene({ scene, children, className = "" }: { scene: string; children: ReactNode; className?: string }) {
  const [before, after = ""] = scene.split("{}");
  return (
    <div className={className}>
      {before.trim() && <p>{before.trim()}</p>}
      {children}
      {after.trim() && <p>{after.trim()}</p>}
    </div>
  );
}
