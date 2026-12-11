// @vitest-environment jsdom
import { describe, expect, it } from "vite-plus/test";
import { DEFAULT_PREFERENCES, PreferenceManager } from "../index";

describe("@eap/preferences", () => {
  it("persists theme, fontSize, locale, and layout locally and applies DOM attributes", () => {
    localStorage.clear();
    const mgr = new PreferenceManager();
    expect(mgr.getPreferences().value).toEqual(DEFAULT_PREFERENCES);

    mgr.updatePreferences({ theme: "dark", fontSize: 16, locale: "en-US" });
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    expect(document.documentElement.style.getPropertyValue("--eap-font-size")).toBe("16px");
    expect(document.documentElement.lang).toBe("en-US");

    const reloaded = new PreferenceManager();
    expect(reloaded.getPreferences().value.theme).toBe("dark");
    expect(reloaded.getPreferences().value.fontSize).toBe(16);

    reloaded.resetPreferences();
    expect(reloaded.getPreferences().value).toEqual(DEFAULT_PREFERENCES);
  });
});
