"use client";

import {
  Ban, CircleSlash, Clock, File, FileX, IdCard, MessageSquare, Play, RotateCcw, ShieldCheck, Upload, EyeOff,
} from "lucide-react";
import type { EventKind, LogEvent } from "@/lib/types";
import { when } from "@/lib/format";
import { restoreFile, runDrill, setLogFilter, useHydrated, useLobby, type LogFilter } from "@/lib/store";
import { useCanManagePasses } from "@/lib/team-roles";

const FILTERS: { id: LogFilter; label: string }[] = [
  { id: "all", label: "Everything" },
  { id: "denied", label: "Turned away" },
  { id: "files", label: "Files" },
  { id: "passes", label: "Passes" },
];

const PICTS: Partial<Record<EventKind, typeof File>> = {
  denied: CircleSlash, "pass-issued": IdCard, "pass-voided": Ban, expired: Clock, added: Upload,
  hidden: EyeOff, restored: RotateCcw, deleted: FileX, prompt: MessageSquare, summary: ShieldCheck,
};

const SIGNS = { capability: "Not on the pass", scope: "Wrong folder", voided: "Pass voided" };

const matches = (f: LogFilter, e: LogEvent) =>
  f === "all" ||
  (f === "denied" && e.kind === "denied") ||
  (f === "files" && ["added", "hidden", "restored", "deleted"].includes(e.kind)) ||
  (f === "passes" && ["pass-issued", "pass-voided", "expired"].includes(e.kind));

export function Logbook() {
  const s = useLobby();
  const canManage = useCanManagePasses();
  const filter = s?.logFilter ?? "all";
  const events = s ? s.events.filter((e) => matches(filter, e)) : [];
  return (
    <>
      <div className="head">
        <div>
          <h1>Logbook</h1>
          <p>Every entry, every exit, and every agent that was turned away at the door.</p>
        </div>
        {/* The drill issues and voids a pass, so it's for admins too. */}
        {canManage && (
          <div className="actions">
            <button className="btn yellow" onClick={runDrill}><Play className="ic" aria-hidden />Run the delete drill</button>
          </div>
        )}
      </div>
      <div className="filters" role="group" aria-label="Filter the logbook">
        {FILTERS.map((f) => (
          <button key={f.id} aria-pressed={f.id === filter} onClick={() => setLogFilter(f.id)}>{f.label}</button>
        ))}
      </div>
      <div className="sheet">
        <ul className="log">
          {s && (events.length ? events.map((e) => <Entry key={e.id} e={e} now={s.now} />) : (
            <li><span /><span /><div className="muted">{s.events.length ? "Nothing here yet." : "Nothing in the logbook yet. Passes, files and agents turned away at the door show up here."}</div></li>
          ))}
        </ul>
      </div>
    </>
  );
}

function Entry({ e, now }: { e: LogEvent; now: number }) {
  const Pict = PICTS[e.kind] ?? File;
  // Clock times and dates depend on the viewer's time zone, so only the browser renders them.
  const hydrated = useHydrated();
  return (
    <li className={e.kind}>
      <time title={hydrated ? new Date(e.at).toLocaleString() : undefined}>{hydrated ? when(e.at, now) : ""}</time>
      <span className={`pict ${e.actor.type}`}><Pict className="ic" aria-hidden /></span>
      <div className="what">
        <b>{e.actor.name}</b>
        <p>{e.text}</p>
        {e.detail && <div className="detail">{e.detail}</div>}
      </div>
      <div>
        {e.kind === "denied" && e.reason && (
          <span className="sign"><CircleSlash className="ic" aria-hidden />{SIGNS[e.reason]}</span>
        )}
        {e.kind === "hidden" && e.fileId && (
          <button className="btn sm" onClick={() => restoreFile(e.fileId!)}><RotateCcw className="ic" aria-hidden />Restore</button>
        )}
      </div>
    </li>
  );
}
