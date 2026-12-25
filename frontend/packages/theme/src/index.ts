export type Theme = "light" | "dark";

const NO_TRANSITION_STYLE_ID = "eap-theme-no-transition";

export function applyTheme(theme: Theme, target: HTMLElement = document.documentElement): void {
  if (target.dataset.theme === theme) return;
  if (typeof document === "undefined" || !document.head) {
    target.dataset.theme = theme;
    return;
  }

  let style = document.getElementById(NO_TRANSITION_STYLE_ID) as HTMLStyleElement | null;
  if (!style) {
    style = document.createElement("style");
    style.id = NO_TRANSITION_STYLE_ID;
    style.textContent = "*, *::before, *::after { transition: none !important; }";
    document.head.appendChild(style);
  }

  target.dataset.theme = theme;
  void window.getComputedStyle(target).color;

  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      document.getElementById(NO_TRANSITION_STYLE_ID)?.remove();
    });
  });
}
