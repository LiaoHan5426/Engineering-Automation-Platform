export type Theme = "light" | "dark";
export function applyTheme(theme: Theme, target: HTMLElement = document.documentElement): void {
  target.dataset.theme = theme;
}
