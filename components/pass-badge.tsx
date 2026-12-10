"use client";

import type { CSSProperties } from "react";
import { Ban, Eye, Folder, Plus } from "lucide-react";
import { ACCESS } from "@/lib/pass-rules";
import type { Pass } from "@/lib/types";
import { clock, left, progress } from "@/lib/format";
import { openPass, useHydrated, voidPass } from "@/lib/store";
import { useCanManagePasses } from "@/lib/team-roles";

/** The pass as a lanyard badge. `big` is the copy shown inside dialogs. */
export function PassBadge({ p, now, big = false }: { p: Pass; now: number; big?: boolean }) {
  const BandIcon = p.status === "voided" ? Ban : p.access === "look" ? Eye : Plus;
  // Clock times depend on the viewer's time zone, so only the browser renders them.
  const hydrated = useHydrated();
  const canManage = useCanManagePasses();
  const band = p.status === "voided" ? "Voided" : p.status === "expired" ? "Expired" : ACCESS[p.access].label;
  return (
    <article className={`badge ${p.access} ${p.status}`}>
      <div className="slot" />
      <div className="band"><BandIcon className="ic" aria-hidden /><b>{band}</b></div>
      <div className="timebar"><i style={{ "--left": progress(p, now) } as CSSProperties} /></div>
      <div className="body">
        <span className="runner">{p.runner}</span>
        <h4>{big ? p.agent : <button onClick={() => openPass(p.id)}>{p.agent}</button>}</h4>
        <span className="where"><Folder className="ic" aria-hidden />{p.folderName}</span>
        <div className="valid">
          <span>
            <small>{p.status === "active" ? `Valid until ${hydrated ? clock(p.expiresAt) : ""}` : "Pass closed"}</small>
            <strong>{left(p, now)}</strong>
          </span>
          {p.status === "active" && !big && canManage && (
            <button className="btn sm danger void" aria-label={`Void the pass for ${p.agent}`} onClick={() => voidPass(p.id)}>
              Void
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
