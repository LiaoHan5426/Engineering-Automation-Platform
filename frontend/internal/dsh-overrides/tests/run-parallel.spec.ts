import { expect, it, vi } from "vite-plus/test";
import { runParallel } from "../src/run-parallel.ts";

it("reports the failing command rather than killing an earlier successful sibling", async () => {
  const report = vi.spyOn(console, "error").mockImplementation(() => {});
  const previous = process.exitCode;
  try {
    const first = 'node -e "setTimeout(()=>process.exit(0),400)"';
    const second = 'node -e "process.exit(7)"';
    await runParallel([first, second]);
    expect(report).toHaveBeenCalledExactlyOnceWith(`run-parallel: failed (7): ${second}`);
    expect(process.exitCode).toBe(7);
  } finally {
    process.exitCode = previous;
    report.mockRestore();
  }
});
