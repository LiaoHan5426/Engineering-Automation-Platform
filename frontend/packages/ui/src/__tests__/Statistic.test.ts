import "../env.d.ts";
import { describe, expect, it, vi } from "vite-plus/test";
import { mount } from "@vue/test-utils";
import Countdown from "../ui/statistic/Countdown.vue";
import Statistic from "../ui/statistic/Statistic.vue";
import { formatCountdown, formatStatisticValue } from "../ui/statistic/format";

describe("Statistic", () => {
  it("formats numbers with groupSeparator and precision", () => {
    expect(formatStatisticValue(1234567.8, { precision: 2 })).toBe("1,234,567.80");
    expect(formatStatisticValue(-98765, { groupSeparator: " " })).toBe("-98 765");
    expect(formatStatisticValue("N/A")).toBe("N/A");
  });

  it("renders title, formatted value, prefix, and suffix", () => {
    const wrapper = mount(Statistic, {
      props: {
        title: "活跃用户",
        value: 268500,
        precision: 0,
        prefix: "$",
        suffix: "USD",
      },
    });
    expect(wrapper.find(".ui-statistic-head").text()).toBe("活跃用户");
    expect(wrapper.find(".ui-statistic-prefix").text()).toBe("$");
    expect(wrapper.find(".ui-statistic-number").text()).toBe("268,500");
    expect(wrapper.find(".ui-statistic-suffix").text()).toBe("USD");
    wrapper.unmount();
  });

  it("supports Countdown formatting and finish emission", () => {
    vi.useFakeTimers();
    try {
      expect(formatCountdown(90_061_000, "DD 天 HH:mm:ss")).toBe("01 天 01:01:01");

      const target = Date.now() + 2000;
      const wrapper = mount(Countdown, {
        props: { title: "剩余时间", value: target, format: "HH:mm:ss" },
      });
      expect(wrapper.find(".ui-statistic-number").text()).toBe("00:00:02");

      vi.advanceTimersByTime(2000);
      expect(wrapper.emitted("finish")).toBeTruthy();
      wrapper.unmount();
    } finally {
      vi.useRealTimers();
    }
  });
});
