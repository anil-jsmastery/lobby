import { DAY, HR, MIN, type FileType, type Pass } from "@/lib/types";

export function ago(t: number, now: number) {
  const d = now - t;
  if (d < 45e3) return "just now";
  if (d < HR) return Math.round(d / MIN) + " min ago";
  if (d < DAY) return Math.round(d / HR) + " h ago";
  const days = Math.round(d / DAY);
  return days === 1 ? "yesterday" : days + " days ago";
}

export const clock = (t: number) =>
  new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

/** Time today, short date otherwise. */
export function when(t: number, now: number) {
  const d = new Date(t);
  return d.toDateString() === new Date(now).toDateString()
    ? clock(t)
    : d.toLocaleDateString([], { month: "short", day: "numeric" });
}

export function left(p: Pass, now: number) {
  if (p.status === "voided") return "Voided " + ago(p.voidedAt ?? now, now);
  const d = p.expiresAt - now;
  if (d <= 0 || p.status === "expired") return "Expired " + ago(p.expiresAt, now);
  if (d < HR) {
    const m = Math.floor(d / MIN);
    const s = Math.floor((d % MIN) / 1e3);
    return `${m}:${String(s).padStart(2, "0")} left`;
  }
  if (d < DAY) return `${Math.floor(d / HR)} h ${Math.floor((d % HR) / MIN)} min left`;
  return `${Math.floor(d / DAY)} days left`;
}

/** 1 → full time left, 0 → none. */
export function progress(p: Pass, now: number) {
  if (p.status !== "active") return 0;
  return Math.max(0, Math.min(1, (p.expiresAt - now) / (p.expiresAt - p.issuedAt)));
}

export const mask = (k: string) => k.slice(0, 6) + "…" + k.slice(-4);

export const formatQuota = (gb: number) => (gb >= 1000 ? gb / 1000 + " TB" : gb + " GB");

/** 1.2 MB, 18 KB. Decimal units, as Backblaze bills them. */
export function formatBytes(n: number) {
  const units = ["B", "KB", "MB", "GB", "TB"];
  let i = 0;
  while (n >= 1000 && i < units.length - 1) {
    n /= 1000;
    i++;
  }
  return `${i && n < 10 ? n.toFixed(1) : Math.round(n)} ${units[i]}`;
}

const TYPES: Record<string, FileType> = {
  pdf: "pdf",
  doc: "doc", docx: "doc", md: "doc", txt: "doc", rtf: "doc",
  xls: "sheet", xlsx: "sheet", csv: "sheet", numbers: "sheet",
  jpg: "image", jpeg: "image", png: "image", gif: "image", webp: "image", svg: "image", heic: "image",
  zip: "archive", tar: "archive", gz: "archive", "7z": "archive", rar: "archive",
};

/** The icon a file gets, from its extension. */
export const fileType = (name: string): FileType => TYPES[name.split(".").pop()?.toLowerCase() ?? ""] ?? "doc";
