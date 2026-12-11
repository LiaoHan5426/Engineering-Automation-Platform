import "../env.d.ts";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vite-plus/test";

const uiStyles = [
  "ai-element/code-block/CodeBlock.vue",
  "ai-element/web-preview/WebPreview.vue",
  "ui/loading/LoadingOverlay.vue",
  "ui/message-box/MessageBoxModal.vue",
  "ui/message/MessageHost.vue",
  "ui/notification/NotificationHost.vue",
  "ui/steps/Step.vue",
  "ui/switch/Switch.vue",
];

function source(path: string) {
  return readFileSync(path, "utf8");
}

describe("shared UI semantic styling fixtures", () => {
  it.each(uiStyles)("uses theme-owned colors in %s", (path) => {
    const styles = source(`src/${path}`).split("<style")[1];
    expect(styles).not.toMatch(/#[\da-f]{3,8}\b|color-mix\(/i);
    expect(styles).toContain("var(--eap-");
  });
});
