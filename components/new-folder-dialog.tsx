"use client";

import { useTransition, type FormEvent } from "react";
import { FolderPlus, X } from "lucide-react";
import { addFolder } from "@/lib/actions";
import { closeNewFolder, selectFolder, toast, useLobby } from "@/lib/store";
import { Modal } from "./modal";

export function NewFolderDialog() {
  const s = useLobby();
  const key = s?.newFolder ?? null;
  return (
    <Modal open={key !== null} onClose={closeNewFolder} aria-labelledby="new-folder-title">
      {key !== null && <NewFolderForm key={key} />}
    </Modal>
  );
}

function NewFolderForm() {
  const [pending, start] = useTransition();

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const input = e.currentTarget.querySelector<HTMLInputElement>("[name=name]");
    const name = input?.value ?? "";
    start(async () => {
      const res = await addFolder(name);
      if (!res.ok) {
        toast(res.error);
        input?.focus();
        return;
      }
      selectFolder(res.id);
      closeNewFolder();
      toast(`${res.name} is ready. Upload files, or give an agent a pass to it.`);
    });
  }

  return (
    <>
      <div className="dlg-head">
        <div>
          <h2 id="new-folder-title">New folder</h2>
          <p>A folder is what a pass opens. Name it for the work inside.</p>
        </div>
        <button className="iconbtn" aria-label="Close" onClick={closeNewFolder}><X className="ic" aria-hidden /></button>
      </div>
      <form className="dlg-body" onSubmit={submit}>
        <label className="f">Folder name
          <input name="name" placeholder="e.g. Q4 brief" maxLength={60} autoComplete="off" data-autofocus />
        </label>
        <div className="dlg-foot">
          <button type="button" className="btn ghost" onClick={closeNewFolder}>Cancel</button>
          <button className="btn primary" type="submit" disabled={pending}>
            <FolderPlus className="ic" aria-hidden />{pending ? "Adding…" : "Add folder"}
          </button>
        </div>
      </form>
    </>
  );
}
