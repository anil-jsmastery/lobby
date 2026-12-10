"use client";

import { Plus } from "lucide-react";
import { openIssue, useLobby } from "@/lib/store";
import { useCanManagePasses } from "@/lib/team-roles";
import { PassBadge } from "./pass-badge";

const ORDER = { active: 0, expired: 1, voided: 2 };

export function FrontDesk() {
  const s = useLobby();
  const canManage = useCanManagePasses();
  const count = (status: keyof typeof ORDER) => s?.passes.filter((p) => p.status === status).length ?? 0;
  const passes = s ? [...s.passes].sort((a, b) => ORDER[a.status] - ORDER[b.status] || b.issuedAt - a.issuedAt) : [];
  return (
    <>
      <div className="head">
        <div>
          <h1>Front desk</h1>
          <p>Every agent wears a pass: one folder, look or look and add, for a set time. Void a pass and the agent is stopped on its next call.</p>
        </div>
        {canManage && (
          <div className="actions">
            <button className="btn primary" onClick={() => openIssue()}><Plus className="ic" aria-hidden />Issue a pass</button>
          </div>
        )}
      </div>
      <div className="counts">
        <span><b>{count("active")}</b> active</span>
        <span><b>{count("expired")}</b> expired</span>
        <span><b>{count("voided")}</b> voided</span>
      </div>
      {s && (passes.length ? (
        <div className="badges">
          {passes.map((p) => <PassBadge key={p.id} p={p} now={s.now} />)}
        </div>
      ) : (
        <div className="sheet">
          <p className="empty">
            No agent has a pass yet.{" "}
            {canManage ? "Issue one to let an agent into a single folder, for as long as you choose." : "A team admin can issue one."}
          </p>
        </div>
      ))}
    </>
  );
}
