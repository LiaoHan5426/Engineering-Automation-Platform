/**
 * Out-of-tree DSH plugin for EAP handoff commands (/prototype-refine, /handoff-fork).
 * Runs inside the DSH engine process via Cordis seam (ctx.commands).
 */
export const name = "eap-commands";

export interface CommandContextLike {
  commands?: {
    register?(def: { name: string; description: string; run: (args: unknown) => Promise<unknown> }): () => void;
  };
}

export function apply(ctx: CommandContextLike): void {
  ctx.commands?.register?.({
    name: "prototype-refine",
    description: "Refine prototype artifact and stream suggestions",
    async run(args) {
      return { command: "prototype-refine", status: "accepted", args };
    },
  });

  ctx.commands?.register?.({
    name: "handoff-fork",
    description: "Fork a seeded implementation session from frozen handoff snapshot",
    async run(args) {
      return { command: "handoff-fork", status: "accepted", args };
    },
  });
}
