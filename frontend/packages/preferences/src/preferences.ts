import { createStorage } from "@eap/utils/storage";
import { readonly, ref } from "vue";
import type { DeepReadonly, Ref } from "vue";
import { DEFAULT_PREFERENCES } from "./config";
import type { Preferences, ThemeMode } from "./config";

const STORAGE_KEY = "preferences:v1";

function resolveTheme(mode: ThemeMode): "light" | "dark" {
  if (mode !== "system") return mode;
  if (
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-color-scheme: dark)").matches
  ) {
    return "dark";
  }
  return "light";
}

function applyPreferencesToDom(prefs: Preferences): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.setAttribute("data-theme", resolveTheme(prefs.theme));
  root.style.setProperty("--eap-font-size", `${prefs.fontSize}px`);
  root.style.fontSize = `${prefs.fontSize}px`;
  root.lang = prefs.locale;
}

export class PreferenceManager {
  private readonly storage = createStorage("eap:", "local");
  private readonly state: Ref<Preferences>;
  private readonly resolvedTheme: Ref<"light" | "dark">;
  private mediaQueryList: MediaQueryList | null = null;
  private mediaListener: (() => void) | null = null;

  constructor(options: { mount?: boolean } = {}) {
    const saved = this.storage.getItem<Partial<Preferences>>(STORAGE_KEY, {});
    const initial: Preferences = {
      ...DEFAULT_PREFERENCES,
      ...saved,
      layout: {
        ...DEFAULT_PREFERENCES.layout,
        ...saved.layout,
      },
    };
    this.state = ref(initial);
    this.resolvedTheme = ref(resolveTheme(initial.theme));
    if (options.mount !== false) {
      this.mount();
    }
  }

  mount(): void {
    applyPreferencesToDom(this.state.value);
    if (
      !this.mediaQueryList &&
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function"
    ) {
      this.mediaQueryList = window.matchMedia("(prefers-color-scheme: dark)");
      this.mediaListener = () => {
        if (this.state.value.theme === "system") {
          this.resolvedTheme.value = resolveTheme(this.state.value.theme);
          applyPreferencesToDom(this.state.value);
        }
      };
      this.mediaQueryList.addEventListener?.("change", this.mediaListener);
    }
  }

  dispose(): void {
    if (this.mediaQueryList && this.mediaListener) {
      this.mediaQueryList.removeEventListener?.("change", this.mediaListener);
    }
    this.mediaQueryList = null;
    this.mediaListener = null;
  }

  getResolvedTheme(): DeepReadonly<Ref<"light" | "dark">> {
    return readonly(this.resolvedTheme);
  }

  getPreferences(): DeepReadonly<Ref<Preferences>> {
    return readonly(this.state);
  }

  updatePreferences(
    patch: Partial<Omit<Preferences, "layout">> & { layout?: Partial<Preferences["layout"]> },
  ): Preferences {
    const next: Preferences = {
      ...this.state.value,
      ...patch,
      layout: {
        ...this.state.value.layout,
        ...patch.layout,
      },
    };
    this.state.value = next;
    this.resolvedTheme.value = resolveTheme(next.theme);
    this.storage.setItem(STORAGE_KEY, next);
    applyPreferencesToDom(next);
    return next;
  }

  resetPreferences(): Preferences {
    const next: Preferences = {
      ...DEFAULT_PREFERENCES,
      layout: { ...DEFAULT_PREFERENCES.layout },
    };
    this.state.value = next;
    this.resolvedTheme.value = resolveTheme(next.theme);
    this.storage.setItem(STORAGE_KEY, next);
    applyPreferencesToDom(next);
    return next;
  }
}

export function createPreferenceManager(options: { mount?: boolean } = {}): PreferenceManager {
  return new PreferenceManager(options);
}

export const preferenceManager = createPreferenceManager();

export function usePreferences() {
  return {
    preferences: preferenceManager.getPreferences(),
    updatePreferences: (
      patch: Partial<Omit<Preferences, "layout">> & { layout?: Partial<Preferences["layout"]> },
    ) => preferenceManager.updatePreferences(patch),
    resetPreferences: () => preferenceManager.resetPreferences(),
  };
}
