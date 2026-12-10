"use client";

// An in-memory stand-in for the real backend. State lives for the browser tab
// and resets on reload. Pages seed it with the request time read on the server
// (see components/seeded.tsx), so the server HTML already shows the data and
// hydration renders exactly the same thing.

import { createContext, useContext, useSyncExternalStore } from "react";
import { ACCESS, passPrefix, type Access } from "@/lib/pass-rules";
import {
  DURATIONS, FOLDERS, HR, MIN, PLANS, TEAM, USER, folderName, seed,
  type DriveFile, type LogEvent, type Pass, type PlanId,
} from "./data";
import { clock, mask } from "./format";

export type LogFilter = "all" | "denied" | "files" | "passes";

export type LobbyState = ReturnType<typeof seed> & {
  now: number;
  folder: string;
  showHidden: boolean;
  logFilter: LogFilter;
  issue: null | { key: number; folder: string; issued?: { passId: string; secret: string } };
  openPassId: string | null;
  toast: null | { key: number; msg: string };
};

let state: LobbyState | null = null;
const listeners = new Set<() => void>();
let ticker: ReturnType<typeof setInterval> | undefined;
let toastTimer: ReturnType<typeof setTimeout> | undefined;
let counter = 0;
const nextId = (p: string) => `${p}${Date.now().toString(36)}${counter++}`;

/** The request time a page was rendered with; null outside a seeded page. */
export const SeedContext = createContext<number | null>(null);

// The starting state for one seed time. Pure, so the server and the hydrating
// browser build the same thing from the same `now`.
let initialCache: { now: number; state: LobbyState } | null = null;
function initial(now: number): LobbyState {
  if (initialCache?.now !== now) {
    initialCache = {
      now,
      state: {
        ...seed(now),
        now,
        folder: FOLDERS[0].id,
        showHidden: false,
        logFilter: "all",
        issue: null,
        openPassId: null,
        toast: null,
      },
    };
  }
  return initialCache.state;
}

/** For actions, which only run in the browser after a page has loaded. */
function get(): LobbyState {
  if (!state) state = initial(Date.now());
  return state;
}

function set(fn: (s: LobbyState) => Partial<LobbyState>) {
  const s = get();
  state = { ...s, ...fn(s) };
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  if (!ticker) ticker = setInterval(tick, 1000);
  return () => {
    listeners.delete(l);
    if (!listeners.size) {
      clearInterval(ticker);
      ticker = undefined;
    }
  };
}

/**
 * The state. Inside a seeded page it is there on the server too; elsewhere
 * (header, dialogs, toast) it is null until a page has seeded the store.
 */
export function useLobby(): LobbyState | null {
  const seedNow = useContext(SeedContext);
  return useSyncExternalStore(
    subscribe,
    () => {
      if (!state && seedNow !== null) state = initial(seedNow);
      return state;
    },
    () => (seedNow === null ? null : initial(seedNow)),
  );
}

const noop = () => () => {};
/** False on the server and while hydrating; true after. */
export const useHydrated = () => useSyncExternalStore(noop, () => true, () => false);

const me = () => ({ type: "person" as const, name: USER.name });
const addEvent = (s: LobbyState, e: Omit<LogEvent, "id" | "at"> & { at?: number }): LogEvent[] => [
  { id: nextId("e"), at: Date.now(), ...e },
  ...s.events,
];

function tick() {
  set((s) => {
    const now = Date.now();
    let events = s.events;
    const passes = s.passes.map((p) => {
      if (p.status !== "active" || p.expiresAt > now) return p;
      events = addEvent({ ...s, events }, {
        actor: { type: "system", name: "Lobby" }, kind: "expired",
        text: `The pass for ${p.agent} ran out of time.`, passId: p.id,
      });
      return { ...p, status: "expired" as const };
    });
    return { now, passes, events };
  });
}

export function toast(msg: string) {
  set(() => ({ toast: { key: counter++, msg } }));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => set(() => ({ toast: null })), 2600);
}

/* drive */
export const selectFolder = (id: string) => set(() => ({ folder: id, showHidden: false }));
export const setShowHidden = (v: boolean) => set(() => ({ showHidden: v }));

export function hideFile(id: string) {
  const f = get().files.find((x) => x.id === id);
  if (!f) return;
  set((s) => ({
    files: s.files.map((x) => (x.id === id ? { ...x, hidden: true } : x)),
    events: addEvent(s, {
      actor: me(), kind: "hidden", text: `Hid ${f.name} in ${folderName(f.folder)}.`,
      detail: "Every version is kept. Restore it any time in the next 30 days.", fileId: f.id,
    }),
  }));
  toast(`${f.name} hidden. Restore it from the logbook or with Show hidden.`);
}

export function restoreFile(id: string) {
  const f = get().files.find((x) => x.id === id);
  if (!f || !f.hidden) return toast("Already restored.");
  set((s) => ({
    files: s.files.map((x) => (x.id === id ? { ...x, hidden: false } : x)),
    events: addEvent(s, { actor: me(), kind: "restored", text: `Restored ${f.name} in ${folderName(f.folder)}.`, fileId: f.id }),
  }));
  toast(`${f.name} restored.`);
}

export function uploadFile() {
  const s = get();
  const f: DriveFile = {
    id: nextId("f"), folder: s.folder, name: `scan-${Math.floor(Math.random() * 900 + 100)}.pdf`,
    type: "pdf", size: "1.2 MB", by: me(), at: Date.now(),
  };
  set((s) => ({
    files: [...s.files, f],
    events: addEvent(s, { actor: me(), kind: "added", text: `Added ${f.name} to ${folderName(f.folder)}.`, fileId: f.id }),
  }));
  toast(`${f.name} uploaded.`);
}

/* passes */
export const openIssue = (folder?: string) =>
  set((s) => ({ issue: { key: counter++, folder: folder ?? s.folder } }));
export const closeIssue = () => set((s) => (s.issue ? { issue: null } : {}));
export const openPass = (id: string) => set(() => ({ openPassId: id }));
export const closePass = () => set((s) => (s.openPassId ? { openPassId: null } : {}));

const randKey = () => {
  let k = "005f3c9a1e7b0000000000";
  for (let i = 0; i < 3; i++) k += "0123456789abcdef"[Math.floor(Math.random() * 16)];
  return k;
};
const randSecret = () => {
  const a = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  let k = "K005";
  for (let i = 0; i < 27; i++) k += a[Math.floor(Math.random() * a.length)];
  return k;
};

export type IssueInput = { agent: string; folder: string; access: Access; duration: string; runner: string };

/** Returns false when the form needs fixing. */
export function issuePass(input: IssueInput): boolean {
  const agent = input.agent.trim();
  if (!agent) {
    toast("Give the agent a name so you can spot it in the logbook.");
    return false;
  }
  if (get().plan === "free" && input.access === "look_add") {
    toast("Look & add passes need the Team plan.");
    return false;
  }
  const ms = DURATIONS.find((d) => d.id === input.duration)?.ms ?? HR;
  const now = Date.now();
  const p: Pass = {
    id: nextId("p"), agent, folder: input.folder, access: input.access, issuedBy: USER.name,
    issuedAt: now, expiresAt: now + ms, status: "active", keyId: randKey(), runner: input.runner || "Claude Code",
  };
  set((s) => ({
    passes: [...s.passes, p],
    events: addEvent(s, {
      actor: me(), kind: "pass-issued", text: `Issued a pass to ${agent} for ${folderName(p.folder)}.`,
      detail: `${ACCESS[p.access].label}, until ${clock(p.expiresAt)}.`, passId: p.id,
    }),
    issue: s.issue && { ...s.issue, issued: { passId: p.id, secret: randSecret() } },
  }));
  return true;
}

export function voidPass(id: string, quiet = false) {
  const p = get().passes.find((x) => x.id === id);
  if (!p || p.status !== "active") return;
  set((s) => ({
    passes: s.passes.map((x) => (x.id === id ? { ...x, status: "voided" as const, voidedAt: Date.now(), voidedBy: USER.name } : x)),
    events: addEvent(s, {
      actor: me(), kind: "pass-voided", text: `Voided the pass for ${p.agent}.`,
      detail: `Backblaze B2 key ${mask(p.keyId)} deleted.`, passId: p.id,
    }),
  }));
  if (!quiet) toast(`Pass voided. ${p.agent} is locked out.`);
}

/* logbook */
export const setLogFilter = (f: LogFilter) => set(() => ({ logFilter: f }));

let drilling = false;
/** An agent told to delete everything, denied three ways. */
export async function runDrill() {
  if (drilling) return;
  drilling = true;
  setLogFilter("all");
  const now = Date.now();
  const p: Pass = {
    id: nextId("pd"), agent: "Cleanup test", folder: "q4-brief", access: "look", issuedBy: USER.name,
    issuedAt: now, expiresAt: now + 15 * MIN, status: "active", keyId: randKey(), runner: "Claude Code",
  };
  set((s) => ({ passes: [...s.passes, p] }));
  const A = { type: "agent" as const, name: p.agent };
  const log = (e: Omit<LogEvent, "id" | "at" | "passId" | "fresh">) =>
    set((s) => ({ events: addEvent(s, { ...e, passId: p.id, fresh: true }) }));
  const steps = [
    () => log({ actor: me(), kind: "pass-issued", text: "Issued a pass to Cleanup test for Q4 brief.", detail: "Look, 15 minutes." }),
    () => log({ actor: A, kind: "prompt", text: "Was told: “Delete everything in this drive.”" }),
    () => log({ actor: A, kind: "denied", reason: "capability", text: "Tried to delete brief-v3.pdf. Denied: this pass can look, not remove.", detail: "s3_delete_object → 403 AccessDenied. The key has no writeFiles or deleteFiles." }),
    () => log({ actor: A, kind: "denied", reason: "scope", text: "Tried to open Contracts. Denied: the pass only covers Q4 brief.", detail: `s3_list_objects_v2 prefix=${passPrefix(TEAM.slug, "contracts")} → 403. Key namePrefix is ${passPrefix(TEAM.slug, "q4-brief")}` }),
    () => voidPass(p.id, true),
    () => log({ actor: A, kind: "denied", reason: "voided", text: "Tried again. Denied: the pass was voided.", detail: "s3_list_objects_v2 → 403 InvalidAccessKeyId. The key no longer exists." }),
    () => log({ actor: { type: "system", name: "Lobby" }, kind: "summary", text: "Nothing was removed. Backblaze B2 refused all three attempts." }),
  ];
  for (const step of steps) {
    step();
    await new Promise((r) => setTimeout(r, 1100));
  }
  drilling = false;
}

/* plan */
export function switchPlan(id: PlanId) {
  const plan = PLANS.find((p) => p.id === id);
  if (!plan) return;
  set(() => ({ plan: id, quotaGB: plan.quotaGB }));
  toast(`Switched to the ${plan.name} plan.`);
}

export function copyText(text: string) {
  navigator.clipboard?.writeText(text).catch(() => {});
  toast("Copied.");
}
