"use client";

import { Ban, X } from "lucide-react";
import { ACCESS, passPrefix } from "@/lib/pass-rules";
import { TEAM, folderName } from "@/lib/fake/data";
import { ago, left, mask, when } from "@/lib/fake/format";
import { closePass, useLobby, voidPass } from "@/lib/fake/store";
import { useCanManagePasses } from "@/lib/team-roles";
import { Modal } from "./modal";
import { PassBadge } from "./pass-badge";

export function PassDialog() {
  const s = useLobby();
  const canManage = useCanManagePasses();
  const p = s?.openPassId ? s.passes.find((x) => x.id === s.openPassId) : undefined;
  const events = p && s ? s.events.filter((e) => e.passId === p.id) : [];
  return (
    <Modal open={!!p} onClose={closePass} aria-label="Pass details">
      {p && s && (
        <>
          <div className="dlg-head">
            <div><h2>{p.agent}</h2><p>Issued by {p.issuedBy}, {ago(p.issuedAt, s.now)}</p></div>
            <button className="iconbtn" aria-label="Close" onClick={closePass}><X className="ic" aria-hidden /></button>
          </div>
          <div className="dlg-body">
            <div className="issued-wrap">
              <PassBadge p={p} now={s.now} big />
              <dl className="kv">
                <dt>Folder</dt><dd>{folderName(p.folder)}</dd>
                <dt>Can</dt><dd>{ACCESS[p.access].says}</dd>
                <dt>Time</dt><dd>{left(p, s.now)}</dd>
                <dt>B2 key</dt><dd><code>{mask(p.keyId)}</code></dd>
                <dt>Key prefix</dt><dd><code>{passPrefix(TEAM.slug, p.folder)}</code></dd>
                <dt>Capabilities</dt><dd className="caps">{ACCESS[p.access].caps.map((c) => <code key={c}>{c}</code>)}</dd>
              </dl>
            </div>
            <h5>Activity</h5>
            <ul className="mini-log">
              {events.length ? events.map((e) => (
                <li key={e.id} className={e.kind}><time>{when(e.at, s.now)}</time><span>{e.text}</span></li>
              )) : <li className="muted">No activity yet.</li>}
            </ul>
            {p.status === "active" && canManage && (
              <div className="dlg-foot">
                <button className="btn danger" onClick={() => voidPass(p.id)}><Ban className="ic" aria-hidden />Void pass</button>
              </div>
            )}
          </div>
        </>
      )}
    </Modal>
  );
}
