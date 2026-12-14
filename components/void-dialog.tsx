"use client";

import { useState } from "react";
import { Ban, X } from "lucide-react";
import { mask } from "@/lib/format";
import { cancelVoid, confirmVoid, useLobby } from "@/lib/store";
import { useCanManagePasses } from "@/lib/team-roles";
import { Modal } from "./modal";

/** Asks before voiding. Closes by itself if the pass stops being active meanwhile. */
export function VoidDialog() {
  const s = useLobby();
  const canManage = useCanManagePasses();
  const p = canManage && s?.voidingId ? s.passes.find((x) => x.id === s.voidingId && x.status === "active") : undefined;
  const [busy, setBusy] = useState(false);

  async function confirm(id: string) {
    // One click, one delete.
    if (busy) return;
    setBusy(true);
    await confirmVoid(id);
    setBusy(false);
  }

  return (
    <Modal open={!!p} onClose={cancelVoid} aria-labelledby="void-title">
      {p && (
        <>
          <div className="dlg-head">
            <div>
              <h2 id="void-title">Void this pass?</h2>
              <p>{p.agent} is stopped on its next call to {p.folderName}.</p>
            </div>
            <button className="iconbtn" aria-label="Close" onClick={cancelVoid}><X className="ic" aria-hidden /></button>
          </div>
          <div className="dlg-body">
            <p>Lobby deletes its Backblaze B2 key <code>{mask(p.keyId)}</code>. This can&apos;t be undone: to let the agent back in, issue a new pass.</p>
            <div className="dlg-foot">
              <button className="btn ghost" onClick={cancelVoid} data-autofocus>Cancel</button>
              <button className="btn danger" onClick={() => confirm(p.id)} disabled={busy}>
                <Ban className="ic" aria-hidden />{busy ? "Voiding…" : "Void pass"}
              </button>
            </div>
          </div>
        </>
      )}
    </Modal>
  );
}
