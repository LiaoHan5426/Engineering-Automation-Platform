export type ThemeMode = "light" | "dark" | "system";
export type LocaleCode = "zh-CN" | "en-US";

export interface Preferences {
  theme: ThemeMode;
  fontSize: number;
  locale: LocaleCode;
  layout: {
    showSessions: boolean;
    showDetails: boolean;
    showBottom: boolean;
  };
}

export const DEFAULT_PREFERENCES: Preferences = {
  theme: "light",
  fontSize: 14,
  locale: "zh-CN",
  layout: {
    showSessions: true,
    showDetails: true,
    showBottom: true,
  },
};
