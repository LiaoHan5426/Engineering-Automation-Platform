import { createVNode, render } from "vue";
import type { Directive, DirectiveBinding } from "vue";
import LoadingOverlay from "./LoadingOverlay.vue";

export interface LoadingOptions {
  target?: HTMLElement | string;
  body?: boolean;
  fullscreen?: boolean;
  lock?: boolean;
  text?: string;
  background?: string;
  customClass?: string;
}

export interface LoadingInstance {
  close: () => void;
}

interface MountedLoadingRecord {
  container: HTMLElement;
  host: HTMLElement;
  fullscreen: boolean;
  lock: boolean;
  prevPosition?: string;
  prevOverflow?: string;
}

const INSTANCE_MAP = new WeakMap<HTMLElement, MountedLoadingRecord>();

function resolveTarget(target?: HTMLElement | string): HTMLElement {
  if (!target) return document.body;
  if (typeof target === "string") {
    return document.querySelector<HTMLElement>(target) ?? document.body;
  }
  return target;
}

function mountOverlay(
  host: HTMLElement,
  options: {
    text?: string;
    background?: string;
    fullscreen: boolean;
    lock: boolean;
    customClass?: string;
  },
): MountedLoadingRecord {
  const existing = INSTANCE_MAP.get(host);
  if (existing) {
    render(
      createVNode(LoadingOverlay, {
        visible: true,
        text: options.text,
        background: options.background,
        fullscreen: options.fullscreen,
        customClass: options.customClass,
      }),
      existing.container,
    );
    return existing;
  }

  let prevPosition: string | undefined;
  if (!options.fullscreen && typeof window !== "undefined") {
    const computedPos = window.getComputedStyle(host).position;
    if (computedPos === "static") {
      prevPosition = host.style.position;
      host.style.position = "relative";
    }
  }

  let prevOverflow: string | undefined;
  if (options.lock) {
    const scrollTarget = options.fullscreen ? document.body : host;
    prevOverflow = scrollTarget.style.overflow;
    scrollTarget.style.overflow = "hidden";
  }

  const container = document.createElement("div");
  container.className = "ui-loading-portal";
  container.style.display = "contents";
  host.appendChild(container);

  render(
    createVNode(LoadingOverlay, {
      visible: true,
      text: options.text,
      background: options.background,
      fullscreen: options.fullscreen,
      customClass: options.customClass,
    }),
    container,
  );

  const record: MountedLoadingRecord = {
    container,
    host,
    fullscreen: options.fullscreen,
    lock: options.lock,
    prevPosition,
    prevOverflow,
  };
  INSTANCE_MAP.set(host, record);
  return record;
}

function unmountOverlay(host: HTMLElement) {
  const record = INSTANCE_MAP.get(host);
  if (!record) return;
  render(null, record.container);
  record.container.remove();
  if (record.prevPosition !== undefined) {
    host.style.position = record.prevPosition;
  }
  if (record.lock) {
    const scrollTarget = record.fullscreen ? document.body : host;
    scrollTarget.style.overflow = record.prevOverflow ?? "";
  }
  INSTANCE_MAP.delete(host);
}

function readDirectiveOptions(el: HTMLElement, binding: DirectiveBinding) {
  const fullscreen = Boolean(binding.modifiers.fullscreen);
  const body = Boolean(binding.modifiers.body);
  const lock = Boolean(binding.modifiers.lock);
  const text =
    el.getAttribute("eap-loading-text") ?? el.getAttribute("element-loading-text") ?? undefined;
  const background =
    el.getAttribute("eap-loading-background") ??
    el.getAttribute("element-loading-background") ??
    undefined;
  const customClass =
    el.getAttribute("eap-loading-custom-class") ??
    el.getAttribute("element-loading-custom-class") ??
    undefined;
  const host = fullscreen || body ? document.body : el;
  return { host, fullscreen, lock, text, background, customClass };
}

export const vLoading: Directive<HTMLElement, boolean> = {
  mounted(el, binding) {
    if (binding.value) {
      const opts = readDirectiveOptions(el, binding);
      mountOverlay(opts.host, opts);
    }
  },
  updated(el, binding) {
    const opts = readDirectiveOptions(el, binding);
    if (binding.value) {
      mountOverlay(opts.host, opts);
    } else {
      unmountOverlay(opts.host);
    }
  },
  unmounted(el, binding) {
    const opts = readDirectiveOptions(el, binding);
    unmountOverlay(opts.host);
  },
};

export function createLoading(options: LoadingOptions = {}): LoadingInstance {
  const fullscreen = options.fullscreen ?? !options.target;
  const lock = options.lock ?? fullscreen;
  const host = fullscreen || options.body ? document.body : resolveTarget(options.target);
  mountOverlay(host, {
    text: options.text,
    background: options.background,
    fullscreen,
    lock,
    customClass: options.customClass,
  });
  return {
    close: () => unmountOverlay(host),
  };
}

export const LoadingService = {
  service: createLoading,
};
