"use client";

import { Fragment, useEffect } from "react";
import {
  Bot, ChevronRight, Download, Eye, EyeOff, File, FileArchive, FileSpreadsheet, FileText,
  Folder, FolderPlus, IdCard, Image as ImageIcon, Link as LinkIcon, Plus, RotateCcw, Upload,
} from "lucide-react";
import { HIDDEN_KEEP_DAYS, type DriveFile, type FileType } from "@/lib/types";
import { ago, formatBytes, formatQuota } from "@/lib/format";
import { planById } from "@/lib/plans";
import {
  downloadFile, hideFile, openIssue, openNewFolder, openPass, restoreFile, selectFolder, setShowHidden, syncFolder, toast, uploadFile,
  useLobby,
} from "@/lib/store";
import { useCanManagePasses } from "@/lib/team-roles";

const FILE_ICONS: Record<FileType, typeof File> = {
  pdf: FileText, doc: FileText, sheet: FileSpreadsheet, image: ImageIcon, archive: FileArchive,
};

export function Drive() {
  const s = useLobby();
  const canManage = useCanManagePasses();
  const open = s?.folder;
  // Each time a folder opens, pick up what agents added or hid there in Backblaze.
  useEffect(() => {
    if (open) syncFolder(open);
  }, [open]);
  if (!s) return null;

  const files = s.files
    .filter((f) => f.folder === s.folder && (s.showHidden || !f.hidden))
    .sort((a, b) => Number(!!a.hidden) - Number(!!b.hidden) || b.at - a.at);
  const hiddenCount = s.files.filter((f) => f.folder === s.folder && f.hidden).length;
  const passes = s.passes.filter((p) => p.folder === s.folder && p.status === "active");
  const name = s.folders.find((f) => f.id === s.folder)?.name ?? "";
  const quotaGB = planById(s.plan).storageGB;
  const quotaBytes = quotaGB * 1e9;

  return (
    <div className="drive">
      <aside className="board" aria-label="Folders">
        <h2><Folder className="ic" aria-hidden />Directory</h2>
        <div>
          {s.folders.map((f) => (
            <button key={f.id} aria-current={f.id === s.folder} onClick={() => selectFolder(f.id)}>
              <span className="arrow"><ChevronRight className="ic" aria-hidden /></span>
              <span>{f.name}</span>
              <small>{f.files === 1 ? "1 file" : `${f.files} files`}</small>
            </button>
          ))}
        </div>
        <div className="meter">
          <b>{formatBytes(s.usedBytes)}</b> <span style={{ color: "#9DA4AC" }}>of {formatQuota(quotaGB)}</span>
          <div className="bar"><i style={{ width: `${Math.min(100, (s.usedBytes / quotaBytes) * 100)}%` }} /></div>
          <small>Stored on Backblaze B2, encrypted at rest</small>
        </div>
      </aside>

      <div className="sheet">
        <div className="sheet-bar">
          <h2>{name}</h2>
          <div className="actions">
            <button className="btn" onClick={openNewFolder}><FolderPlus className="ic" aria-hidden />New folder</button>
            {canManage && <button className="btn" onClick={() => openIssue()}><IdCard className="ic" aria-hidden />Give an agent a pass</button>}
            <button className="btn primary" onClick={() => uploadFile(s.folder)} disabled={!s.folder}><Upload className="ic" aria-hidden />Upload</button>
          </div>
        </div>
        <div className="access-strip">
          <span>
            {passes.length ? (
              <>
                Passes for this folder:
                {passes.map((p) => (
                  <Fragment key={p.id}>
                    {" "}
                    <button className={`mini-badge ${p.access}`} onClick={() => openPass(p.id)}>
                      {p.access === "look" ? <Eye className="ic" aria-hidden /> : <Plus className="ic" aria-hidden />}
                      {p.agent}
                    </button>
                  </Fragment>
                ))}
              </>
            ) : "No agent has a pass for this folder."}
          </span>
          <label className="toggle">
            <input type="checkbox" checked={s.showHidden} onChange={(e) => setShowHidden(e.target.checked)} />
            <span>Show hidden ({hiddenCount})</span>
          </label>
        </div>
        <table className="files">
          <thead>
            <tr>
              <th>Name</th><th className="col-by">Added by</th><th className="col-at">Changed</th><th>Size</th>
              <th><span className="sr">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            {files.length ? files.map((f) => <FileRow key={f.id} f={f} now={s.now} />) : (
              <tr><td colSpan={5} className="empty">{name} is empty. Upload a file, or give an agent a Look &amp; add pass.</td></tr>
            )}
            {s.showHidden && hiddenCount > 0 && (
              <tr><td colSpan={5} className="hidden-note">Hidden files are removed for good {HIDDEN_KEEP_DAYS} days after they&apos;re hidden. Restore one before then to keep it.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function FileRow({ f, now }: { f: DriveFile; now: number }) {
  const Icon = FILE_ICONS[f.type] ?? File;
  return (
    <tr className={f.hidden ? "hidden-row" : undefined}>
      <td><span className="fname"><Icon className="ic" aria-hidden />{f.name}</span></td>
      <td className="col-by"><span className="by">{f.by.type === "agent" && <Bot className="ic" aria-hidden />}{f.by.name}</span></td>
      <td className="col-at muted">{ago(f.at, now)}</td>
      <td className="muted">{f.size}</td>
      <td>
        <div className="rowact">
          {f.hidden ? (
            <button className="btn sm" onClick={() => restoreFile(f.id)}><RotateCcw className="ic" aria-hidden />Restore</button>
          ) : (
            <>
              <button className="iconbtn" aria-label={`Download ${f.name}`} onClick={() => downloadFile(f.id)}><Download className="ic" aria-hidden /></button>
              <button className="iconbtn" aria-label="Copy share link" onClick={() => toast("Share link copied. It works for 7 days.")}><LinkIcon className="ic" aria-hidden /></button>
              <button className="iconbtn" aria-label={`Hide ${f.name}`} onClick={() => hideFile(f.id)}><EyeOff className="ic" aria-hidden /></button>
            </>
          )}
        </div>
      </td>
    </tr>
  );
}
