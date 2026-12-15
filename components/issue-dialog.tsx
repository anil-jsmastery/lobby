"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { Copy, CreditCard, Eye, IdCard, Lock, Plus, X } from "lucide-react";
import { ACCESS, passPrefix, type Access } from "@/lib/pass-rules";
import { passBlocked, planById, type PlanId } from "@/lib/plans";
import { DURATIONS, RUNNERS, type Folder, type Pass } from "@/lib/types";
import { closeIssue, copyText, issuePass, useLobby } from "@/lib/store";
import { useCanManagePasses } from "@/lib/team-roles";
import { Modal } from "./modal";
import { PassBadge } from "./pass-badge";

export function IssueDialog() {
  const s = useLobby();
  const canManage = useCanManagePasses();
  const issue = canManage ? s?.issue ?? null : null;
  // The team data catches up after the refresh; until then, show the pass the server sent back.
  const issued = issue?.issued && (s?.passes.find((p) => p.id === issue.issued?.pass.id) ?? issue.issued.pass);
  return (
    <Modal open={!!issue} onClose={closeIssue} aria-labelledby="issue-title">
      {issue && s && (issued && issue.issued
        ? <Issued p={issued} secret={issue.issued.secret} bucket={issue.issued.bucket} now={s.now} prefix={passPrefix(s.teamId, slugOf(s.folders, issued.folder))} />
        : <IssueForm
            key={issue.key} folder={issue.folder} folders={s.folders} plan={s.plan}
            activeNow={s.passes.filter((p) => p.status === "active").length}
          />)}
    </Modal>
  );
}

const slugOf = (folders: Folder[], id: string) => folders.find((f) => f.id === id)?.slug ?? "";

function CloseButton() {
  return (
    <button className="iconbtn" aria-label="Close" onClick={closeIssue}><X className="ic" aria-hidden /></button>
  );
}

function IssueForm({ folder, folders, plan, activeNow }: { folder: string; folders: Folder[]; plan: PlanId; activeNow: number }) {
  const [busy, setBusy] = useState(false);
  const [access, setAccess] = useState<Access>("look");
  const [duration, setDuration] = useState<string>("1h");
  // The server checks the same thing. This says so before the admin clicks.
  const ms = DURATIONS.find((d) => d.id === duration)?.ms ?? 0;
  const blocked = passBlocked(planById(plan), { access, durationMs: ms, activeNow });
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    // One click, one key.
    if (busy || blocked) return;
    const form = e.currentTarget;
    const fd = new FormData(form);
    setBusy(true);
    const ok = await issuePass({
      agent: String(fd.get("agent") ?? ""),
      folder: String(fd.get("folder")),
      access: String(fd.get("access")),
      duration: String(fd.get("duration")),
      runner: String(fd.get("runner") ?? ""),
    });
    setBusy(false);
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
              <input type="radio" name="access" value="look" checked={access === "look"} onChange={() => setAccess("look")} />
              <span className="sw" style={{ background: "var(--blue)" }}><Eye className="ic" aria-hidden /></span>
              <span><b>Look</b><small>List and open files. Nothing else.</small></span>
            </label>
            <label className="choice">
              <input type="radio" name="access" value="look_add" checked={access === "look_add"} onChange={() => setAccess("look_add")} />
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
                <input type="radio" name="duration" value={d.id} checked={duration === d.id} onChange={() => setDuration(d.id)} />{d.label}
              </label>
            ))}
          </div>
        </fieldset>
        <label className="f">Where the agent runs
          <select name="runner">{RUNNERS.map((r) => <option key={r}>{r}</option>)}</select>
        </label>
        {blocked && (
          <div className="warn" role="status">
            <CreditCard className="ic" aria-hidden />
            <span>{blocked} <Link href="/plan" onClick={closeIssue}>See plans</Link></span>
          </div>
        )}
        <div className="dlg-foot">
          <button type="button" className="btn ghost" onClick={closeIssue}>Cancel</button>
          <button className="btn primary" type="submit" disabled={busy || !!blocked}>
            <IdCard className="ic" aria-hidden />{busy ? "Issuing…" : "Issue pass"}
          </button>
        </div>
      </form>
    </>
  );
}

/**
 * The key only works under its prefix, and a list without it comes back 403 "not entitled".
 * The MCP server has no setting for a default bucket or prefix, so the agent is told in words.
 */
function firstMessage(p: Pass, bucket: string, prefix: string) {
  return [
    `You have a Lobby pass for the Backblaze B2 bucket ${bucket}, folder prefix ${prefix}.`,
    `${ACCESS[p.access].says.replace("this folder", "that folder")} Nothing outside it.`,
    `Always use bucket ${bucket} and pass prefix "${prefix}" when you list files, and keep every file name under that prefix.`,
    `A 403 "not entitled" means the prefix was missing or wrong, not that the key lacks a capability.`,
  ].join("\n");
}

function Issued({ p, secret, bucket, now, prefix }: { p: Pass; secret: string; bucket: string; now: number; prefix: string }) {
  const name = `lobby-${prefix.split("/").at(-2)}`;
  const claude = `claude mcp add ${name} \\\n  -e B2_APPLICATION_KEY_ID=${p.keyId} \\\n  -e B2_APPLICATION_KEY=${secret} \\\n  -- npx -y @backblaze-labs/b2-mcp`;
  const message = firstMessage(p, bucket, prefix);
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
              <dt>Bucket</dt><dd><code>{bucket}</code></dd>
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
        <h5>First message for the agent</h5>
        <div className="code">{message}
          <button className="iconbtn" aria-label="Copy first message" onClick={() => copyText(message)}><Copy className="ic" aria-hidden /></button>
        </div>
        <div className="dlg-foot"><button className="btn primary" onClick={closeIssue}>Done</button></div>
      </div>
    </>
  );
}
