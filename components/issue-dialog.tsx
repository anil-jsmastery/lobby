"use client";

import type { FormEvent } from "react";
import { Copy, Eye, IdCard, Lock, Plus, X } from "lucide-react";
import { passPrefix } from "@/lib/pass-rules";
import { DURATIONS, RUNNERS, type Folder, type Pass } from "@/lib/types";
import { closeIssue, copyText, issuePass, useLobby } from "@/lib/store";
import { useCanManagePasses } from "@/lib/team-roles";
import { Modal } from "./modal";
import { PassBadge } from "./pass-badge";

export function IssueDialog() {
  const s = useLobby();
  const canManage = useCanManagePasses();
  const issue = canManage ? s?.issue ?? null : null;
  const issued = issue?.issued && s?.passes.find((p) => p.id === issue.issued?.passId);
  return (
    <Modal open={!!issue} onClose={closeIssue} aria-labelledby="issue-title">
      {issue && s && (issued && issue.issued
        ? <Issued p={issued} secret={issue.issued.secret} now={s.now} prefix={passPrefix(s.teamId, slugOf(s.folders, issued.folder))} />
        : <IssueForm key={issue.key} folder={issue.folder} folders={s.folders} />)}
    </Modal>
  );
}

const slugOf = (folders: Folder[], id: string) => folders.find((f) => f.id === id)?.slug ?? "";

function CloseButton() {
  return (
    <button className="iconbtn" aria-label="Close" onClick={closeIssue}><X className="ic" aria-hidden /></button>
  );
}

function IssueForm({ folder, folders }: { folder: string; folders: Folder[] }) {
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    const ok = issuePass({
      agent: String(fd.get("agent") ?? ""),
      folder: String(fd.get("folder")),
      access: String(fd.get("access")),
      duration: String(fd.get("duration")),
      runner: String(fd.get("runner") ?? ""),
    });
    if (!ok && !String(fd.get("agent") ?? "").trim()) form.querySelector<HTMLInputElement>("[name=agent]")?.focus();
  }

  return (
    <>
      <div className="dlg-head">
        <div>
          <h2 id="issue-title">Issue a pass</h2>
          <p>The agent gets its own Backblaze B2 key for one folder. Void it whenever you want.</p>
        </div>
        <CloseButton />
      </div>
      <form className="dlg-body" onSubmit={submit}>
        <label className="f">Agent name<input name="agent" placeholder="e.g. Research agent" autoComplete="off" data-autofocus /></label>
        <label className="f">Folder
          <select name="folder" defaultValue={folder}>
            {folders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
          </select>
        </label>
        <fieldset>
          <legend>What it can do</legend>
          <div className="choices">
            <label className="choice">
              <input type="radio" name="access" value="look" defaultChecked />
              <span className="sw" style={{ background: "var(--blue)" }}><Eye className="ic" aria-hidden /></span>
              <span><b>Look</b><small>List and open files. Nothing else.</small></span>
            </label>
            <label className="choice">
              <input type="radio" name="access" value="look_add" />
              <span className="sw" style={{ background: "var(--green)" }}><Plus className="ic" aria-hidden /></span>
              <span><b>Look &amp; add</b><small>Also upload new files. Never remove.</small></span>
            </label>
          </div>
        </fieldset>
        <fieldset>
          <legend>For how long</legend>
          <div className="durs">
            {DURATIONS.map((d) => (
              <label key={d.id} className="choice">
                <input type="radio" name="duration" value={d.id} defaultChecked={d.id === "1h"} />{d.label}
              </label>
            ))}
          </div>
        </fieldset>
        <label className="f">Where the agent runs
          <select name="runner">{RUNNERS.map((r) => <option key={r}>{r}</option>)}</select>
        </label>
        <div className="dlg-foot">
          <button type="button" className="btn ghost" onClick={closeIssue}>Cancel</button>
          <button className="btn primary" type="submit"><IdCard className="ic" aria-hidden />Issue pass</button>
        </div>
      </form>
    </>
  );
}

function Issued({ p, secret, now, prefix }: { p: Pass; secret: string; now: number; prefix: string }) {
  const name = `lobby-${prefix.split("/").at(-2)}`;
  const claude = `claude mcp add ${name} \\\n  -e B2_APPLICATION_KEY_ID=${p.keyId} \\\n  -e B2_APPLICATION_KEY=${secret} \\\n  -- npx -y @backblaze-labs/b2-mcp`;
  const json = JSON.stringify(
    { mcpServers: { [name]: { command: "npx", args: ["-y", "@backblaze-labs/b2-mcp"], env: { B2_APPLICATION_KEY_ID: p.keyId, B2_APPLICATION_KEY: secret } } } },
    null, 2,
  );
  return (
    <>
      <div className="dlg-head">
        <div>
          <h2 id="issue-title">Pass issued</h2>
          <p>Hand these to the agent now. Lobby won&apos;t show the secret again.</p>
        </div>
        <CloseButton />
      </div>
      <div className="dlg-body">
        <div className="issued-wrap">
          <PassBadge p={p} now={now} big />
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div className="warn">
              <Lock className="ic" aria-hidden />
              <span>Paste these into the agent&apos;s MCP settings. The secret is shown once and Lobby never stores it.</span>
            </div>
            <dl className="kv">
              <dt>B2 key ID</dt><dd><code>{p.keyId}</code></dd>
              <dt>Key prefix</dt><dd><code>{prefix}</code></dd>
            </dl>
          </div>
        </div>
        <h5>Claude Code</h5>
        <div className="code">{claude}
          <button className="iconbtn" aria-label="Copy command" onClick={() => copyText(claude)}><Copy className="ic" aria-hidden /></button>
        </div>
        <h5>JetBrains Air or any MCP client</h5>
        <div className="code">{json}
          <button className="iconbtn" aria-label="Copy JSON" onClick={() => copyText(json)}><Copy className="ic" aria-hidden /></button>
        </div>
        <div className="dlg-foot"><button className="btn primary" onClick={closeIssue}>Done</button></div>
      </div>
    </>
  );
}
