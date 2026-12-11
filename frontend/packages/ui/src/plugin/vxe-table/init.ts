import { VxeUI } from "@vxe-ui/core";
import type { VxeGlobalConfig } from "@vxe-ui/core";
import { defineComponent, h } from "vue";
import type { App } from "vue";
import VxeUITable from "vxe-table";
import PaginationBar from "../../components/pagination-bar/PaginationBar.vue";
import Badge from "../../ui/badge/Badge.vue";
import Button from "../../ui/button/Button.vue";
import type { SetupVxeTableOptions } from "./types";

let initialized = false;

function registerDefaultRenderers() {
  VxeUI.renderer.add("CellBadge", {
    renderTableDefault(renderOpts: any, params: any) {
      const { column, row } = params;
      const value = row?.[column.field];
      const props = (renderOpts.props ?? {}) as Record<string, unknown>;
      return h(Badge, props, () => (value === null || value === undefined ? "" : String(value)));
    },
  });

  VxeUI.renderer.add("CellLink", {
    renderTableDefault(renderOpts: any, params: any) {
      const { column, row } = params;
      const value = row?.[column.field];
      const props = (renderOpts.props ?? {}) as Record<string, unknown>;
      const onClick =
        typeof renderOpts.events?.click === "function"
          ? () => renderOpts.events?.click?.(params)
          : undefined;
      return h(Button, { variant: "link", size: "sm", ...props, onClick }, () =>
        value === null || value === undefined ? "" : String(value),
      );
    },
  });
}

const VxePagerAdapter = defineComponent({
  name: "VxePager",
  props: {
    currentPage: { type: Number, default: 1 },
    pageSize: { type: Number, default: 10 },
    total: { type: Number, default: 0 },
    enabled: { type: Boolean, default: true },
  },
  emits: ["page-change"],
  setup(props, { emit }) {
    return () => {
      if (!props.enabled) return null;
      return h(
        "div",
        {
          class: "eap-vxe-pager",
          style: {
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "10px 4px 2px",
            fontSize: "12px",
            color: "var(--eap-muted)",
          },
        },
        [
          h("span", null, `共 ${props.total} 条`),
          h(PaginationBar, {
            page: props.currentPage,
            itemsPerPage: props.pageSize,
            total: props.total,
            "onUpdate:page": (nextPage: number) => {
              emit("page-change", {
                type: "current",
                currentPage: nextPage,
                pageSize: props.pageSize,
              });
            },
          }),
        ],
      );
    };
  },
});

const VxeButtonAdapter = defineComponent({
  name: "VxeButton",
  props: {
    content: { type: [String, Number], default: undefined },
    icon: { type: String, default: undefined },
    circle: { type: Boolean, default: false },
    round: { type: Boolean, default: false },
    type: { type: String, default: "button" },
    mode: { type: String, default: "button" },
    status: { type: String, default: undefined },
    size: { type: String, default: undefined },
    disabled: { type: Boolean, default: false },
    title: { type: String, default: undefined },
    className: { type: String, default: undefined },
  },
  emits: ["click"],
  setup(props, { emit, slots, attrs }) {
    return () =>
      h(
        "button",
        {
          ...attrs,
          type: "button",
          disabled: props.disabled,
          title: props.title,
          class: [
            "vxe-button",
            props.mode ? `type--${props.mode}` : "type--button",
            props.status ? `theme--${props.status}` : undefined,
            props.size ? `size--${props.size}` : undefined,
            {
              "is--circle": props.circle,
              "is--round": props.round,
              "is--disabled": props.disabled,
            },
            props.className,
          ],
          style: {
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            gap: "4px",
            height: "28px",
            minWidth: props.circle ? "28px" : undefined,
            padding: props.circle ? "0" : "0 10px",
            borderRadius: props.circle ? "999px" : "var(--eap-control-radius, 6px)",
            border: "1px solid var(--eap-border)",
            background: "var(--eap-surface)",
            color: "var(--eap-text)",
            cursor: props.disabled ? "not-allowed" : "pointer",
            fontSize: "13px",
          },
          onClick: (ev: MouseEvent) => {
            if (!props.disabled) emit("click", { $event: ev });
          },
        },
        [
          props.icon ? h("i", { class: ["vxe-button--icon", props.icon] }) : null,
          slots.default
            ? slots.default()
            : props.content !== null && props.content !== undefined
              ? String(props.content)
              : null,
        ],
      );
  },
});

function registerDefaultComponents() {
  if (!VxeUI.getComponent("VxePager" as never)) {
    VxeUI.component(VxePagerAdapter);
  }
  if (!VxeUI.getComponent("VxeButton" as never)) {
    VxeUI.component(VxeButtonAdapter);
  }
}

export function syncVxeTableTheme(theme?: "light" | "dark") {
  if (theme) {
    VxeUI.setTheme(theme);
    return;
  }
  if (typeof document !== "undefined") {
    const current = document.documentElement.getAttribute("data-theme");
    VxeUI.setTheme(current === "dark" ? "dark" : "light");
  }
}

/**
 * Initializes VxeUI global configuration, built-in cell renderers, and theme sync.
 * Safe to call multiple times; runs once unless `options` are explicitly provided.
 */
export function initVxeTable(options?: SetupVxeTableOptions) {
  if (initialized && !options) return;

  VxeUI.setConfig({
    grid: {
      align: "center",
      border: false,
      columnConfig: {
        resizable: true,
      },
      formConfig: {
        enabled: false,
      },
      proxyConfig: {
        autoLoad: true,
        response: {
          result: "items",
          total: "total",
          list: "items",
        },
        showActiveMsg: true,
        showResponseMsg: false,
      },
      round: true,
      showOverflow: true,
      size: "small",
    },
    ...options?.globalConfig,
  } as VxeGlobalConfig);

  registerDefaultRenderers();
  registerDefaultComponents();
  syncVxeTableTheme();
  options?.configVxeTable?.(VxeUI);
  initialized = true;
}

/**
 * Registers vxe-table V4 components and EAP defaults on a Vue app instance.
 */
export function setupVxeTable(app: App, options?: SetupVxeTableOptions) {
  initVxeTable(options);
  app.use(VxeUITable, options?.globalConfig);
}
