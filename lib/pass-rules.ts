// The only place that decides what an agent can do with a pass.
// Ask before changing anything here (see CLAUDE.md, "Pass rules").

export type Access = "look" | "look_add";

export const ACCESS = {
  look: {
    label: "Look",
    caps: ["listBuckets", "listFiles", "readFiles"],
    says: "Can list and open files in this folder.",
  },
  look_add: {
    label: "Look & add",
    caps: ["listBuckets", "listFiles", "readFiles", "writeFiles"],
    says: "Can list, open and add files in this folder.",
  },
} as const satisfies Record<Access, { label: string; caps: readonly string[]; says: string }>;

/** The only path a pass key may reach. */
export const passPrefix = (team: string, folder: string) => `teams/${team}/${folder}/`;
