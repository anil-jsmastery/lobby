"use client";

// What the screens show: the team's data, read from the database on the server
// and passed down through TeamProvider, plus this tab's own screen state (the
// open folder, dialogs, toast, a ticking clock). Pages render with the request
// time (see components/seeded.tsx and components/team-screen.tsx), so the
// server HTML and the hydrating browser show exactly the same thing.

import { createContext, useContext, useMemo, useSyncExternalStore, type ReactNode } from "react";
import SparkMD5 from "spark-md5";
import {
  finishUpload, getDownloadLink, hideFile as hideOnServer, issuePass as issueOnServer, restoreFile as restoreOnServer, startUpload,
  syncFolder as syncOnServer, voidPass as voidOnServer,
} from "@/lib/actions";
import { PLANS, type PlanId } from "@/lib/fake/data";
import type { Pass, TeamData } from "@/lib/types";

export type LogFilter = "all" | "denied" | "files" | "passes";

export type UiState = {
  now: number;
  /** The open folder's id; null means the first one. */
  folder: string | null;
  showHidden: boolean;
  logFilter: LogFilter;
  /** `issued.secret` lives only here, until the dialog closes. */
  issue: null | { key: number; folder: string; issued?: { pass: Pass; secret: string; bucket: string } };
  openPassId: string | null;
  /** The pass whose Void is waiting for a confirm. */
  voidingId: string | null;
  /** The New folder dialog, keyed so each opening starts empty. */
  newFolder: number | null;
  toast: null | { key: number; msg: string };
  /** Until plans come from Clerk. */
  plan: PlanId;
  quotaGB: number;
};

const NowContext = createContext<number | null>(null);
const TeamContext = createContext<TeamData | null>(null);

/** The request time a page was rendered with. */
export function NowProvider({ now, children }: { now: number; children: ReactNode }) {
  return <NowContext.Provider value={now}>{children}</NowContext.Provider>;
}

export function TeamProvider({ now, data, children }: { now: number; data: TeamData; children: ReactNode }) {
  return (
    <NowProvider now={now}>
      <TeamContext.Provider value={data}>{children}</TeamContext.Provider>
    </NowProvider>
  );
}

let state: UiState | null = null;
const listeners = new Set<() => void>();
let ticker: ReturnType<typeof setInterval> | undefined;
let toastTimer: ReturnType<typeof setTimeout> | undefined;
let counter = 0;

// The starting state for one request time. Pure, so the server and the
// hydrating browser build the same thing from the same `now`.
let initialCache: UiState | null = null;
function initial(now: number): UiState {
  if (initialCache?.now !== now) {
    initialCache = {
      now, folder: null, showHidden: false, logFilter: "all", issue: null, openPassId: null, voidingId: null,
      newFolder: null, toast: null, plan: "team", quotaGB: 1000,
    };
  }
  return initialCache;
}

/** For actions, which only run in the browser after a page has loaded. */
function get(): UiState {
  if (!state) state = initial(Date.now());
  return state;
}

function set(fn: (s: UiState) => Partial<UiState>) {
  const s = get();
  state = { ...s, ...fn(s) };
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  if (!ticker) ticker = setInterval(() => set(() => ({ now: Date.now() })), 1000);
  return () => {
    listeners.delete(l);
    if (!listeners.size) {
      clearInterval(ticker);
      ticker = undefined;
    }
  };
}

/** This tab's screen state; null outside a page that knows the request time. */
export function useUi(): UiState | null {
  const seedNow = useContext(NowContext);
  return useSyncExternalStore(
    subscribe,
    () => {
      if (!state && seedNow !== null) state = initial(seedNow);
      return state;
    },
    () => (seedNow === null ? null : initial(seedNow)),
  );
}

export type Lobby = TeamData & Omit<UiState, "folder"> & { folder: string };

/**
 * The team's data and the screen state together. Null outside a team screen.
 * Passes that ran out since the page loaded show as expired.
 */
export function useLobby(): Lobby | null {
  const data = useContext(TeamContext);
  const ui = useUi();
  const passes = useMemo(
    () => data?.passes.map((p) => (p.status === "active" && ui && p.expiresAt <= ui.now ? { ...p, status: "expired" as const } : p)),
    [data, ui],
  );
  if (!data || !ui || !passes) return null;
  const folder = data.folders.some((f) => f.id === ui.folder) ? ui.folder! : data.folders[0]?.id ?? "";
  return { ...data, ...ui, passes, folder };
}

const noop = () => () => {};
/** False on the server and while hydrating; true after. */
export const useHydrated = () => useSyncExternalStore(noop, () => true, () => false);

export function toast(msg: string) {
  set(() => ({ toast: { key: counter++, msg } }));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => set(() => ({ toast: null })), 2600);
}

/* drive */
export const selectFolder = (id: string) => set(() => ({ folder: id, showHidden: false }));
/** Checks the open folder against Backblaze. The drive works without it, so a failure stays quiet. */
export const syncFolder = (id: string) => void syncOnServer(id).catch(() => {});
export const setShowHidden = (v: boolean) => set(() => ({ showHidden: v }));
export const openNewFolder = () => set(() => ({ newFolder: counter++ }));
export const closeNewFolder = () => set((s) => (s.newFolder === null ? {} : { newFolder: null }));

/**
 * Content-MD5 for a file, read in pieces so big files don't fill memory. Our bucket
 * has Object Lock, and Backblaze then refuses an upload without it (tested 2026-12-11).
 */
async function contentMd5(file: File) {
  const md5 = new SparkMD5.ArrayBuffer();
  const step = 8 * 1024 * 1024;
  for (let at = 0; at < file.size; at += step) md5.append(await file.slice(at, at + step).arrayBuffer());
  const hex = md5.end();
  return btoa(String.fromCharCode(...(hex.match(/../g) ?? []).map((h) => parseInt(h, 16))));
}

/** Pick a file and send it straight to Backblaze with a short-lived link from our server. */
export function uploadFile(folderId: string) {
  const input = document.createElement("input");
  input.type = "file";
  input.onchange = async () => {
    const file = input.files?.[0];
    if (!file) return;
    try {
      toast(`Uploading ${file.name}…`);
      // Hash first, so a big file doesn't use up the link's 15 minutes.
      const md5 = await contentMd5(file);
      const start = await startUpload({ folderId, name: file.name, size: file.size, type: file.type });
      if (!start.ok) return toast(start.error);
      const headers = { "Content-Type": start.contentType, "Content-MD5": md5 };
      const put = await fetch(start.url, { method: "PUT", body: file, headers });
      if (!put.ok) return toast(`${start.name} didn't upload. Try again.`);
      const done = await finishUpload({ folderId, name: start.name });
      toast(done.ok ? `${done.name} uploaded.` : done.error);
    } catch {
      toast(`${file.name} didn't upload. Try again.`);
    }
  };
  input.click();
}

export async function downloadFile(id: string) {
  try {
    const link = await getDownloadLink(id);
    if (!link.ok) return toast(link.error);
    const a = document.createElement("a");
    a.href = link.url;
    a.rel = "noopener";
    a.click();
    toast("Download started. The link works for 15 minutes.");
  } catch {
    toast("Couldn't start the download. Try again.");
  }
}

export async function hideFile(id: string) {
  try {
    const r = await hideOnServer(id);
    toast(r.ok ? r.message : r.error);
  } catch {
    toast("Couldn't hide that file. Try again.");
  }
}

export async function restoreFile(id: string) {
  try {
    const r = await restoreOnServer(id);
    toast(r.ok ? r.message : r.error);
  } catch {
    toast("Couldn't restore that file. Try again.");
  }
}

// The delete drill comes next. Until then, it says so instead of pretending.
const STORAGE_SOON = "This isn't built yet.";
export const runDrill = () => toast(`The delete drill: ${STORAGE_SOON}`);

/* passes */
export const openIssue = (folder?: string) => set((s) => ({ issue: { key: counter++, folder: folder ?? s.folder ?? "" } }));
export const closeIssue = () => set((s) => (s.issue ? { issue: null } : {}));
export const openPass = (id: string) => set(() => ({ openPassId: id }));
export const closePass = () => set((s) => (s.openPassId ? { openPassId: null } : {}));

export type IssueInput = { agent: string; folder: string; access: string; duration: string; runner: string };

/** Makes the pass on the server. Resolves false when it wasn't issued. */
export async function issuePass(input: IssueInput): Promise<boolean> {
  if (!input.agent.trim()) {
    toast("Give the agent a name so you can spot it in the logbook.");
    return false;
  }
  const key = get().issue?.key;
  try {
    const r = await issueOnServer({ ...input, folderId: input.folder });
    if (!r.ok) {
      toast(r.error);
      return false;
    }
    // Show the secret only if the same dialog is still open.
    set((s) => (s.issue && s.issue.key === key ? { issue: { ...s.issue, issued: { pass: r.pass, secret: r.secret, bucket: r.bucket } } } : {}));
    return true;
  } catch {
    toast("Couldn't issue the pass. Try again.");
    return false;
  }
}

/** Void asks first. */
export const voidPass = (id: string) => set(() => ({ voidingId: id }));
export const cancelVoid = () => set((s) => (s.voidingId ? { voidingId: null } : {}));

/** After the confirm: the server deletes the key in Backblaze, then marks the pass voided. */
export async function confirmVoid(id: string) {
  try {
    const r = await voidOnServer(id);
    toast(r.ok ? r.message : r.error);
  } catch {
    toast("Couldn't void the pass. It's still active. Try again.");
  }
  set((s) => (s.voidingId === id ? { voidingId: null } : {}));
}

/* logbook */
export const setLogFilter = (f: LogFilter) => set(() => ({ logFilter: f }));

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
