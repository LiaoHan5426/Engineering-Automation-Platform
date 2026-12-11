import { isClient } from "./common";

/**
 * Update CSS custom properties on document.documentElement.
 */
export function updateCSSVariables(
  variables: Record<string, string>,
  target?: HTMLElement | null,
): void {
  if (!isClient) return;
  const el = target ?? document.documentElement;
  for (const [key, value] of Object.entries(variables)) {
    el.style.setProperty(key, value);
  }
}

export interface VisibleDomRect {
  top: number;
  bottom: number;
  left: number;
  right: number;
  width: number;
  height: number;
}

export function getElementVisibleRect(element?: HTMLElement | null): VisibleDomRect {
  if (!element || !isClient) {
    return { top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0 };
  }
  const rect = element.getBoundingClientRect();
  const viewWidth = window.innerWidth || document.documentElement.clientWidth;
  const viewHeight = window.innerHeight || document.documentElement.clientHeight;
  const top = Math.max(rect.top, 0);
  const left = Math.max(rect.left, 0);
  const bottom = Math.min(rect.bottom, viewHeight);
  const right = Math.min(rect.right, viewWidth);
  return {
    top,
    bottom,
    left,
    right,
    width: Math.max(0, right - left),
    height: Math.max(0, bottom - top),
  };
}

export function triggerWindowResize(): void {
  if (!isClient) return;
  window.dispatchEvent(new Event("resize"));
}
