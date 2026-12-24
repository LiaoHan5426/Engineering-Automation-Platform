<script setup lang="ts">
import { onBeforeUnmount, onMounted, reactive, ref } from "vue";
import { useRouter } from "vue-router";

const router = useRouter();
const particleCanvas = ref<HTMLCanvasElement | null>(null);
const sectionCapsRef = ref<HTMLElement | null>(null);
const sectionDevRef = ref<HTMLElement | null>(null);
const sectionEcoRef = ref<HTMLElement | null>(null);
const revealed = reactive({ caps: false, dev: false, eco: false });
const paused = reactive({ plugin: false, tasks: false, workflow: false, trace: false });
const copied = reactive({ cmd1: false, cmd2: false });

// Card 1 looping simulation state
const pluginStep = ref(0);
const timerSeconds = ref(1500);
// Card 3 looping workflow state
const workflowPhase = ref(0);
// Card 4 looping trace highlight
const traceStep = ref(0);

const marqueeItems = [
  { kind: "Button", tag: "@eap/ui", desc: "Primary / Outline / Ghost" },
  { kind: "Input", tag: "@eap/ui", desc: "Accessible Form Control" },
  { kind: "Dialog", tag: "reka-ui", desc: "Portal Overlay & Focus" },
  { kind: "VxeGrid", tag: "vxe-table", desc: "Virtual Data Table" },
  { kind: "AppShell", tag: "@eap/layout", desc: "Responsive Shell" },
  { kind: "Card", tag: "@eap/ui", desc: "Surface Container" },
];

const pluginRows = [
  { name: "modules/website", ver: "0.1.0", desc: "产品介绍门户（MF Remote）" },
  { name: "modules/workspace", ver: "0.1.0", desc: "对话、代码与 Axure 原型器" },
  { name: "modules/console", ver: "0.1.0", desc: "业务与规则控制台" },
  { name: "modules/admin", ver: "0.1.0", desc: "模块版本热升级中心" },
  { name: "dsh-workbench", ver: "0.3.0-rc.4", desc: "官方 DSH 工作台（iframe）" },
];

const traceRows = [
  { role: "SYSTEM", color: "#94a3b8", label: "Cordis + Seam Registry", ms: "12ms" },
  { role: "USER", color: "#60a5fa", label: "Commit prototype handoff", ms: "18ms" },
  { role: "CONTEXT", color: "#a78bfa", label: "Inject @eap/ui design tree", ms: "34ms" },
  { role: "ASSISTANT", color: "#34d399", label: "Plan & scaffold components", ms: "410ms" },
  { role: "TOOL", color: "#fbbf24", label: "vp check && vue-tsc", ms: "1.2s" },
];

let loopTimer: ReturnType<typeof setInterval> | undefined;
let rafId: number | undefined;
let observer: IntersectionObserver | undefined;

function copyCommand(key: "cmd1" | "cmd2", text: string) {
  void navigator.clipboard?.writeText(text);
  copied[key] = true;
  setTimeout(() => {
    copied[key] = false;
  }, 1800);
}

function formatTimer(totalSec: number): string {
  const m = String(Math.floor(totalSec / 60)).padStart(2, "0");
  const s = String(totalSec % 60).padStart(2, "0");
  return `${m}:${s}`;
}

function startParticles() {
  const canvas = particleCanvas.value;
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const width = 620;
  const height = 420;
  canvas.width = width * dpr;
  canvas.height = height * dpr;
  ctx.scale(dpr, dpr);

  const dots = Array.from({ length: 48 }, () => ({
    x: Math.random() * width,
    y: Math.random() * height,
    size: 1.5 + Math.random() * 2.5,
    vy: 0.25 + Math.random() * 0.55,
    alpha: 0.25 + Math.random() * 0.65,
  }));

  const tick = () => {
    ctx.clearRect(0, 0, width, height);
    for (const d of dots) {
      d.y -= d.vy;
      if (d.y < -8) {
        d.y = height + 8;
        d.x = Math.random() * width;
      }
      ctx.fillStyle = `rgba(166, 194, 255, ${d.alpha})`;
      ctx.fillRect(d.x, d.y, d.size, d.size);
    }
    rafId = requestAnimationFrame(tick);
  };
  rafId = requestAnimationFrame(tick);
}

onMounted(() => {
  loopTimer = setInterval(() => {
    if (!paused.plugin) {
      pluginStep.value = (pluginStep.value + 1) % 4;
      timerSeconds.value = timerSeconds.value > 1475 ? timerSeconds.value - 1 : 1500;
    }
    if (!paused.workflow) {
      workflowPhase.value = (workflowPhase.value + 1) % 3;
    }
    if (!paused.trace) {
      traceStep.value = (traceStep.value + 1) % traceRows.length;
    }
  }, 1100);

  if (typeof IntersectionObserver !== "undefined") {
    observer = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          if (e.target === sectionCapsRef.value) revealed.caps = true;
          if (e.target === sectionDevRef.value) revealed.dev = true;
          if (e.target === sectionEcoRef.value) revealed.eco = true;
        }
      },
      { threshold: 0.08 },
    );
    if (sectionCapsRef.value) observer.observe(sectionCapsRef.value);
    if (sectionDevRef.value) observer.observe(sectionDevRef.value);
    if (sectionEcoRef.value) observer.observe(sectionEcoRef.value);
  } else {
    revealed.caps = true;
    revealed.dev = true;
    revealed.eco = true;
  }

  const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  if (!reduced) startParticles();
});

onBeforeUnmount(() => {
  if (loopTimer) clearInterval(loopTimer);
  if (rafId) cancelAnimationFrame(rafId);
  observer?.disconnect();
});
</script>

<template>
  <div class="ds-website">
    <!-- Hero + Atmospheric Nebula + Desktop App Preview -->
    <section class="ds-hero">
      <div class="ds-hero-nebula" aria-hidden="true" />
      <div class="ds-hero-mask" aria-hidden="true" />

      <div class="ds-hero-inner">
        <div class="ds-preview-pill ds-enter ds-enter-1">
          <span class="sparkle">✦</span> PREVIEW · EAP v0.3
        </div>
        <h1 class="ds-hero-title ds-enter ds-enter-2">
          <span>Engineering Automation</span>
          <span>Ready to use. Right now.</span>
        </h1>
        <p class="ds-hero-sub ds-enter ds-enter-3">
          对话与代码、@eap/ui 原型编排、知识规则治理与同栈模块热升级——基于 DSH
          引擎构建的自有工程自动化平台。
        </p>

        <div class="ds-hero-cta ds-enter ds-enter-4">
          <button
            id="website-enter-workspace"
            type="button"
            class="ds-cta-main"
            @click="router.push('/app/workspace')"
          >
            进入使用入口 →
          </button>
          <button
            type="button"
            class="ds-cta-secondary"
            @click="router.push('/app/workspace/prototype')"
          >
            打开原型搭建器
          </button>
          <button type="button" class="ds-cta-ghost" @click="router.push('/app/workbench')">
            DSH 工作台
          </button>
        </div>

        <!-- macOS-style Desktop Preview Window -->
        <div class="ds-window ds-enter ds-enter-5">
          <div class="ds-window-bar">
            <div class="ds-traffic">
              <span class="dot-red" /><span class="dot-yellow" /><span class="dot-green" />
            </div>
            <span class="ds-window-title">EAP Portal · Workspace & Prototype</span>
            <span class="ds-window-badge">MF Runtime</span>
          </div>
          <div class="ds-window-body">
            <aside class="ds-win-sidebar">
              <div class="ds-win-logo">EAP Workspace</div>
              <div class="ds-win-nav is-active">对话与代码</div>
              <div class="ds-win-nav">原型搭建器</div>
              <div class="ds-win-nav">DSH 工作台</div>
            </aside>
            <div class="ds-win-main">
              <div class="ds-win-bubble user">
                基于 @eap/ui 搭建一个带筛选与弹窗的控制台模块并交接开发
              </div>
              <div class="ds-win-bubble assistant">
                <div class="ds-win-thought">Thought · Cordis + @eap/ui</div>
                <p>
                  已生成结构化原型工件并在
                  <code>modules/console</code>
                  完成热加载注册。点击右侧或上方按钮即可进入真实可交互工作区。
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- Section 1: 4 Looping Interactive Demo Cards -->
    <section ref="sectionCapsRef" class="ds-section" :class="{ 'is-visible': revealed.caps }">
      <div class="ds-section-head">
        <h2>Expanding capabilities. Work on your terms.</h2>
        <p>四个核心能力以同栈热插拔模块与 DSH 原生引擎协同运转</p>
      </div>

      <div class="ds-demo-stack">
        <!-- Demo 1: Plugin / Module Hot Swap + Live Timer -->
        <article class="ds-demo-card">
          <div class="ds-demo-info">
            <h3>一切皆可热插拔扩展</h3>
            <p>
              <code>modules/*</code> 基于 Vite 8 Module Federation 独立构建，Admin 动态切换版本 URL
              即可完成热升级，基座无需重发。
            </p>
            <button
              type="button"
              class="ds-pause-btn"
              :aria-label="paused.plugin ? 'Resume demo' : 'Pause demo'"
              @click="paused.plugin = !paused.plugin"
            >
              {{ paused.plugin ? "▶ Resume demo" : "⏸ Pause demo" }}
            </button>
          </div>
          <figure class="ds-demo-stage">
            <div class="sim-plugin-header">
              <span>Admin · 模块版本治理</span>
              <span class="sim-timer-pill">⏱ {{ formatTimer(timerSeconds) }} Focus</span>
            </div>
            <div class="sim-plugin-list">
              <div
                v-for="(row, idx) in pluginRows"
                :key="row.name"
                class="sim-plugin-row"
                :class="{ 'is-highlight': pluginStep === idx }"
              >
                <div>
                  <strong>{{ row.name }}</strong>
                  <span class="sim-ver">v{{ row.ver }}</span>
                  <div class="sim-desc">{{ row.desc }}</div>
                </div>
                <span class="sim-toggle" :class="{ 'is-on': idx <= pluginStep || idx === 4 }" />
              </div>
            </div>
          </figure>
        </article>

        <!-- Demo 2: Infinite Vertical Marquee + Stationary Diff Card -->
        <article class="ds-demo-card">
          <div class="ds-demo-info">
            <h3>Axure 式原型到代码交接</h3>
            <p>
              直接使用 <code>@eap/ui</code> 组件与组合组件编排原型，冻结工件后无缝移交 DSH
              工作台实现代码变更。
            </p>
            <button
              type="button"
              class="ds-pause-btn"
              :aria-label="paused.tasks ? 'Resume demo' : 'Pause demo'"
              @click="paused.tasks = !paused.tasks"
            >
              {{ paused.tasks ? "▶ Resume demo" : "⏸ Pause demo" }}
            </button>
          </div>
          <figure class="ds-demo-stage sim-marquee-stage">
            <div class="sim-marquee-col" :class="{ 'is-paused': paused.tasks }">
              <div class="sim-marquee-track">
                <div
                  v-for="(item, i) in [...marqueeItems, ...marqueeItems]"
                  :key="`${item.kind}-${i}`"
                  class="sim-marquee-item"
                >
                  <span class="sim-chip">{{ item.tag }}</span>
                  <strong>{{ item.kind }}</strong>
                  <small>{{ item.desc }}</small>
                </div>
              </div>
            </div>
            <div class="sim-diff-card">
              <div class="sim-diff-head">
                <span>Review · turn 1</span>
                <span class="diff-stat">+18 -3</span>
              </div>
              <div class="sim-diff-file">modules/console/src/entry.ts</div>
              <pre
                class="sim-diff-code"
              ><code><span class="diff-add">+ const entry: RemoteModuleEntry = &#123;</span>
<span class="diff-add">+   id: "console",</span>
<span class="diff-add">+   routes: [&#123; path: "/", component &#125;],</span>
<span class="diff-del">- // legacy static iframe route</span></code></pre>
            </div>
          </figure>
        </article>

        <!-- Demo 3: Expanding Workflow / Handoff Simulation -->
        <article class="ds-demo-card">
          <div class="ds-demo-info">
            <h3>适配你的研发工作流</h3>
            <p>
              通过 <code>/api/eap/*</code> 控制面网关，前期 Python 快速验证，生产平滑切换至 Spring
              Boot 4 + JDK 25。
            </p>
            <button
              type="button"
              class="ds-pause-btn"
              :aria-label="paused.workflow ? 'Resume demo' : 'Pause demo'"
              @click="paused.workflow = !paused.workflow"
            >
              {{ paused.workflow ? "▶ Resume demo" : "⏸ Pause demo" }}
            </button>
          </div>
          <figure class="ds-demo-stage sim-workflow-stage">
            <div class="sim-prompt-bubble">“冻结当前原型并创建 DSH 开发交接会话”</div>
            <div class="sim-step-status">
              <span class="pulse-dot" />
              <span>{{
                workflowPhase === 0
                  ? "Deep diving..."
                  : workflowPhase === 1
                    ? "Calling handoff_commit..."
                    : "Session ready ✓"
              }}</span>
            </div>
            <div class="sim-tool-card" :class="{ 'is-expanded': workflowPhase === 1 }">
              <div class="sim-tool-head">POST /api/eap/handoff/commit</div>
              <pre
                v-if="workflowPhase >= 1"
                class="sim-tool-json"
              ><code>{ "status": "SESSION_CREATED", "isSeeded": true }</code></pre>
            </div>
          </figure>
        </article>

        <!-- Demo 4: Developer Execution Trace -->
        <article class="ds-demo-card">
          <div class="ds-demo-info">
            <h3>全链路可观测与调试</h3>
            <p>
              保留官方 DSH Turn、Tool、Approval 与 Replay 事件流，结合门户端边界校验确保零回归。
            </p>
            <button
              type="button"
              class="ds-pause-btn"
              :aria-label="paused.trace ? 'Resume demo' : 'Pause demo'"
              @click="paused.trace = !paused.trace"
            >
              {{ paused.trace ? "▶ Resume demo" : "⏸ Pause demo" }}
            </button>
          </div>
          <figure class="ds-demo-stage sim-trace-stage">
            <div class="sim-trace-bar">
              <span>Duration: 1.67s</span>
              <span>Turns: 2</span>
              <span>Calls: 5</span>
            </div>
            <div class="sim-trace-list">
              <div
                v-for="(row, idx) in traceRows"
                :key="row.role"
                class="sim-trace-row"
                :class="{ 'is-active': traceStep === idx }"
              >
                <span class="trace-role" :style="{ color: row.color }">{{ row.role }}</span>
                <span class="trace-label">{{ row.label }}</span>
                <span class="trace-ms">{{ row.ms }}</span>
              </div>
            </div>
          </figure>
        </article>
      </div>
    </section>

    <!-- Section 2: Developer Experience (Copy Command Cards) -->
    <section ref="sectionDevRef" class="ds-section" :class="{ 'is-visible': revealed.dev }">
      <div class="ds-section-head">
        <h2>Developer experience</h2>
        <p>一条命令并行启动基座与全部热插拔模块，或拉起完整 DSH 宿主联调</p>
      </div>
      <div class="ds-cmd-grid">
        <div class="ds-cmd-card">
          <div class="ds-cmd-title">并行启动门户与全部 MF 模块</div>
          <div class="ds-cmd-box">
            <code>$ vpr dev:portal</code>
            <button
              type="button"
              class="ds-copy-btn"
              @click="copyCommand('cmd1', 'vpr dev:portal')"
            >
              {{ copied.cmd1 ? "Copied" : "Copy" }}
            </button>
          </div>
        </div>
        <div class="ds-cmd-card">
          <div class="ds-cmd-title">启动官方 DSH Host + 工作台</div>
          <div class="ds-cmd-box">
            <code>$ vpr dev</code>
            <button type="button" class="ds-copy-btn" @click="copyCommand('cmd2', 'vpr dev')">
              {{ copied.cmd2 ? "Copied" : "Copy" }}
            </button>
          </div>
        </div>
      </div>
    </section>

    <!-- Section 3: Ecosystem CTA over CSS Grid + Particle Canvas -->
    <section ref="sectionEcoRef" class="ds-ecosystem" :class="{ 'is-visible': revealed.eco }">
      <div class="ds-grid-bg" aria-hidden="true" />
      <div class="ds-orb ds-orb-1" aria-hidden="true" />
      <div class="ds-orb ds-orb-2" aria-hidden="true" />
      <canvas ref="particleCanvas" class="ds-particles" aria-hidden="true" />

      <div class="ds-eco-content">
        <h2>立即进入 EAP 自有工具平台</h2>
        <p>面向工程自动化的统一工作台、原型搭建与模块治理中心</p>
        <div class="ds-eco-links">
          <button type="button" class="ds-eco-pill" @click="router.push('/app/workspace')">
            对话与代码 →
          </button>
          <button
            type="button"
            class="ds-eco-pill"
            @click="router.push('/app/workspace/prototype')"
          >
            原型搭建器 →
          </button>
          <button type="button" class="ds-eco-pill" @click="router.push('/app/console')">
            业务控制台 →
          </button>
          <button type="button" class="ds-eco-pill" @click="router.push('/app/admin')">
            模块热升级 →
          </button>
        </div>
      </div>
    </section>

    <footer class="ds-footer">
      <span>Engineering Automation Platform · Open Architecture · Vue 3 + Vite 8 + DSH</span>
    </footer>
  </div>
</template>

<style scoped>
.ds-website {
  background: #000;
  color: #f8fafc;
  overflow-x: hidden;
}

/* Hero + Nebula */
.ds-hero {
  position: relative;
  padding: 128px 24px 72px;
  text-align: center;
  overflow: hidden;
}

.ds-hero-nebula {
  position: absolute;
  inset: -120px -10% auto -10%;
  height: 760px;
  background: radial-gradient(
    at 78% 36%,
    rgba(119, 127, 137, 0.55) 0%,
    rgba(32, 74, 126, 0.72) 38%,
    rgba(0, 0, 0, 0) 75%
  );
  filter: blur(28px);
  pointer-events: none;
  animation: ds-nebula-drift 10s ease-in-out infinite alternate;
}

.ds-hero-mask {
  position: absolute;
  inset: 0;
  background: linear-gradient(to bottom, transparent 45%, #000 100%);
  pointer-events: none;
}

.ds-hero-inner {
  position: relative;
  max-width: 980px;
  margin: 0 auto;
}

.ds-enter {
  opacity: 0;
  transform: translateY(24px);
  filter: blur(10px);
  animation: ds-hero-in 0.85s cubic-bezier(0.16, 1, 0.3, 1) forwards;
}

.ds-enter-1 {
  animation-delay: 40ms;
}
.ds-enter-2 {
  animation-delay: 130ms;
}
.ds-enter-3 {
  animation-delay: 220ms;
}
.ds-enter-4 {
  animation-delay: 300ms;
}
.ds-enter-5 {
  animation-delay: 380ms;
}

.ds-preview-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  letter-spacing: 0.14em;
  color: #a6c2ff;
  margin-bottom: 18px;
}

.ds-hero-title {
  font-size: clamp(36px, 5vw, 58px);
  line-height: 1.12;
  font-weight: 700;
  margin: 0 0 20px;
  letter-spacing: -0.025em;
  display: flex;
  flex-direction: column;
}

.ds-hero-sub {
  max-width: 660px;
  margin: 0 auto 30px;
  font-size: 16px;
  line-height: 1.65;
  color: rgba(255, 255, 255, 0.68);
}

.ds-hero-cta {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  margin-bottom: 52px;
}

.ds-cta-main {
  border: 0;
  background: #fff;
  color: #090d16;
  font-size: 14px;
  font-weight: 600;
  padding: 11px 24px;
  border-radius: 999px;
  cursor: pointer;
  transition:
    transform 0.2s ease,
    box-shadow 0.2s ease;
}

.ds-cta-main:hover {
  transform: translateY(-2px);
  box-shadow: 0 10px 30px rgba(166, 194, 255, 0.35);
}

.ds-cta-secondary {
  border: 1px solid rgba(255, 255, 255, 0.22);
  background: rgba(255, 255, 255, 0.08);
  color: #fff;
  font-size: 14px;
  padding: 10px 20px;
  border-radius: 999px;
  cursor: pointer;
  transition: background-color 0.2s ease;
}

.ds-cta-secondary:hover {
  background: rgba(255, 255, 255, 0.16);
}

.ds-cta-ghost {
  border: 0;
  background: transparent;
  color: #a6c2ff;
  font-size: 14px;
  padding: 10px 14px;
  cursor: pointer;
}

/* Desktop Mockup Window */
.ds-window {
  border-radius: 14px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  background: rgba(15, 23, 42, 0.85);
  box-shadow: 0 28px 80px rgba(0, 0, 0, 0.7);
  overflow: hidden;
  text-align: left;
}

.ds-window-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 16px;
  background: rgba(255, 255, 255, 0.04);
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
}

.ds-traffic {
  display: flex;
  gap: 7px;
}

.ds-traffic span {
  width: 11px;
  height: 11px;
  border-radius: 50%;
}

.dot-red {
  background: #ff5f56;
}
.dot-yellow {
  background: #ffbd2e;
}
.dot-green {
  background: #27c93f;
}

.ds-window-title {
  font-size: 12px;
  color: rgba(255, 255, 255, 0.6);
}

.ds-window-badge {
  font-size: 11px;
  color: #a6c2ff;
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(166, 194, 255, 0.14);
}

.ds-window-body {
  display: grid;
  grid-template-columns: 200px 1fr;
  min-height: 220px;
}

.ds-win-sidebar {
  padding: 16px;
  border-right: 1px solid rgba(255, 255, 255, 0.08);
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.ds-win-logo {
  font-size: 13px;
  font-weight: 600;
  margin-bottom: 8px;
  color: #fff;
}

.ds-win-nav {
  font-size: 12px;
  padding: 7px 10px;
  border-radius: 6px;
  color: rgba(255, 255, 255, 0.6);
}

.ds-win-nav.is-active {
  background: rgba(166, 194, 255, 0.16);
  color: #d2e0ff;
}

.ds-win-main {
  padding: 22px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.ds-win-bubble.user {
  align-self: flex-end;
  padding: 10px 14px;
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.1);
  font-size: 13px;
}

.ds-win-bubble.assistant {
  font-size: 13px;
  line-height: 1.65;
  color: rgba(255, 255, 255, 0.85);
}

.ds-win-thought {
  font-size: 11px;
  color: #a6c2ff;
  margin-bottom: 4px;
}

/* Sections */
.ds-section {
  max-width: 1100px;
  margin: 0 auto;
  padding: 72px 24px;
  opacity: 0;
  transform: translateY(24px);
  transition:
    opacity 0.65s cubic-bezier(0.16, 1, 0.3, 1),
    transform 0.65s cubic-bezier(0.16, 1, 0.3, 1);
}

.ds-section.is-visible {
  opacity: 1;
  transform: none;
}

.ds-section-head {
  text-align: center;
  margin-bottom: 40px;
}

.ds-section-head h2 {
  font-size: 32px;
  font-weight: 700;
  margin: 0 0 10px;
}

.ds-section-head p {
  color: rgba(255, 255, 255, 0.6);
  font-size: 15px;
  margin: 0;
}

.ds-demo-stack {
  display: flex;
  flex-direction: column;
  gap: 24px;
}

.ds-demo-card {
  display: grid;
  grid-template-columns: 0.9fr 1.1fr;
  gap: 28px;
  padding: 28px;
  border-radius: 16px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  background: rgba(15, 23, 42, 0.45);
  align-items: center;
}

.ds-demo-info h3 {
  font-size: 22px;
  font-weight: 600;
  margin: 0 0 10px;
}

.ds-demo-info p {
  font-size: 14px;
  line-height: 1.65;
  color: rgba(255, 255, 255, 0.68);
  margin: 0 0 18px;
}

.ds-pause-btn {
  border: 1px solid rgba(255, 255, 255, 0.18);
  background: rgba(255, 255, 255, 0.06);
  color: rgba(255, 255, 255, 0.85);
  font-size: 12px;
  padding: 6px 12px;
  border-radius: 999px;
  cursor: pointer;
}

.ds-demo-stage {
  margin: 0;
  border-radius: 12px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: #090d16;
  padding: 16px;
  min-height: 220px;
  overflow: hidden;
}

/* Demo 1 */
.sim-plugin-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 12px;
  color: rgba(255, 255, 255, 0.7);
  margin-bottom: 10px;
}

.sim-timer-pill {
  padding: 3px 10px;
  border-radius: 999px;
  background: rgba(32, 74, 126, 0.45);
  color: #d2e0ff;
  font-family: ui-monospace, monospace;
}

.sim-plugin-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.sim-plugin-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 8px 12px;
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.06);
  transition:
    background-color 0.3s ease,
    border-color 0.3s ease;
}

.sim-plugin-row.is-highlight {
  background: rgba(166, 194, 255, 0.12);
  border-color: rgba(166, 194, 255, 0.35);
}

.sim-ver {
  margin-left: 8px;
  font-size: 11px;
  color: #a6c2ff;
}

.sim-desc {
  font-size: 11px;
  color: rgba(255, 255, 255, 0.55);
}

.sim-toggle {
  width: 30px;
  height: 16px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.18);
  position: relative;
  transition: background-color 0.25s ease;
}

.sim-toggle::after {
  content: "";
  position: absolute;
  top: 2px;
  left: 2px;
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: #fff;
  transition: transform 0.25s ease;
}

.sim-toggle.is-on {
  background: #3b82f6;
}

.sim-toggle.is-on::after {
  transform: translateX(14px);
}

/* Demo 2: Marquee + Diff */
.sim-marquee-stage {
  display: grid;
  grid-template-columns: 0.85fr 1.15fr;
  gap: 12px;
  height: 220px;
}

.sim-marquee-col {
  overflow: hidden;
  mask-image: linear-gradient(to bottom, transparent, #000 18%, #000 82%, transparent);
}

.sim-marquee-track {
  display: flex;
  flex-direction: column;
  gap: 8px;
  animation: ds-marquee-up 14s linear infinite;
}

.sim-marquee-col.is-paused .sim-marquee-track {
  animation-play-state: paused;
}

.sim-marquee-item {
  padding: 8px 10px;
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: rgba(255, 255, 255, 0.04);
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 12px;
}

.sim-chip {
  font-size: 10px;
  color: #a6c2ff;
}

.sim-diff-card {
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  background: #0f172a;
  padding: 12px;
  font-size: 12px;
}

.sim-diff-head {
  display: flex;
  justify-content: space-between;
  margin-bottom: 6px;
}

.diff-stat {
  color: #34d399;
}

.sim-diff-file {
  font-size: 11px;
  color: rgba(255, 255, 255, 0.55);
  margin-bottom: 8px;
}

.sim-diff-code {
  margin: 0;
  font-size: 11px;
  line-height: 1.55;
  overflow-x: auto;
}

.diff-add {
  color: #4ade80;
}

.diff-del {
  color: #f87171;
}

/* Demo 3 */
.sim-workflow-stage {
  display: flex;
  flex-direction: column;
  gap: 12px;
  justify-content: center;
}

.sim-prompt-bubble {
  align-self: flex-end;
  padding: 8px 12px;
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.1);
  font-size: 12px;
}

.sim-step-status {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: #a6c2ff;
}

.pulse-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #38bdf8;
  animation: ds-pulse 1.5s infinite;
}

.sim-tool-card {
  padding: 10px 12px;
  border-radius: 8px;
  border: 1px solid rgba(166, 194, 255, 0.25);
  background: rgba(32, 74, 126, 0.22);
  transition: transform 0.3s ease;
}

.sim-tool-card.is-expanded {
  transform: scale(1.02);
}

.sim-tool-head {
  font-size: 12px;
  font-family: ui-monospace, monospace;
}

.sim-tool-json {
  margin: 8px 0 0;
  font-size: 11px;
  color: #86efac;
}

/* Demo 4 */
.sim-trace-bar {
  display: flex;
  gap: 14px;
  font-size: 11px;
  color: rgba(255, 255, 255, 0.65);
  margin-bottom: 10px;
  padding-bottom: 8px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
}

.sim-trace-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.sim-trace-row {
  display: grid;
  grid-template-columns: 82px 1fr 48px;
  align-items: center;
  font-size: 12px;
  padding: 6px 8px;
  border-radius: 6px;
  transition: background-color 0.25s ease;
}

.sim-trace-row.is-active {
  background: rgba(166, 194, 255, 0.14);
}

.trace-role {
  font-weight: 700;
  font-size: 11px;
}

.trace-ms {
  text-align: right;
  color: rgba(255, 255, 255, 0.5);
  font-family: ui-monospace, monospace;
}

/* Developer Experience Commands */
.ds-cmd-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 20px;
}

.ds-cmd-card {
  padding: 20px;
  border-radius: 14px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  background: rgba(15, 23, 42, 0.45);
}

.ds-cmd-title {
  font-size: 14px;
  font-weight: 600;
  margin-bottom: 12px;
}

.ds-cmd-box {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 10px 14px;
  border-radius: 8px;
  background: #05070c;
  border: 1px solid rgba(255, 255, 255, 0.08);
  font-family: ui-monospace, monospace;
  font-size: 13px;
}

.ds-copy-btn {
  border: 1px solid rgba(255, 255, 255, 0.2);
  background: rgba(255, 255, 255, 0.06);
  color: #fff;
  font-size: 12px;
  padding: 4px 10px;
  border-radius: 6px;
  cursor: pointer;
}

/* Ecosystem Grid + Particles */
.ds-ecosystem {
  position: relative;
  padding: 96px 24px;
  text-align: center;
  overflow: hidden;
  opacity: 0;
  transform: translateY(20px);
  transition:
    opacity 0.65s ease,
    transform 0.65s ease;
}

.ds-ecosystem.is-visible {
  opacity: 1;
  transform: none;
}

.ds-grid-bg {
  position: absolute;
  inset: 0;
  background-image:
    linear-gradient(to right, rgba(166, 194, 255, 0.08) 1px, transparent 1px),
    linear-gradient(to bottom, rgba(166, 194, 255, 0.08) 1px, transparent 1px);
  background-size: 36px 36px;
  mask-image: radial-gradient(ellipse at center, #000 30%, transparent 75%);
  pointer-events: none;
}

.ds-orb {
  position: absolute;
  border-radius: 50%;
  filter: blur(60px);
  pointer-events: none;
}

.ds-orb-1 {
  width: 320px;
  height: 320px;
  left: 22%;
  top: 10%;
  background: rgba(32, 74, 126, 0.45);
}

.ds-orb-2 {
  width: 280px;
  height: 280px;
  right: 20%;
  bottom: 10%;
  background: rgba(56, 189, 248, 0.25);
}

.ds-particles {
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  width: 620px;
  height: 420px;
  mix-blend-mode: screen;
  mask-image: radial-gradient(circle at center, #000 40%, transparent 75%);
  pointer-events: none;
}

.ds-eco-content {
  position: relative;
  max-width: 720px;
  margin: 0 auto;
}

.ds-eco-content h2 {
  font-size: 32px;
  margin: 0 0 10px;
}

.ds-eco-content p {
  color: rgba(255, 255, 255, 0.65);
  margin: 0 0 28px;
}

.ds-eco-links {
  display: flex;
  justify-content: center;
  flex-wrap: wrap;
  gap: 10px;
}

.ds-eco-pill {
  border: 1px solid rgba(255, 255, 255, 0.18);
  background: rgba(15, 23, 42, 0.7);
  color: #fff;
  font-size: 13px;
  padding: 8px 16px;
  border-radius: 999px;
  cursor: pointer;
  transition:
    border-color 0.2s ease,
    transform 0.2s ease;
}

.ds-eco-pill:hover {
  border-color: #a6c2ff;
  transform: translateY(-2px);
}

.ds-footer {
  padding: 28px 24px 40px;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
  text-align: center;
  font-size: 12px;
  color: rgba(255, 255, 255, 0.45);
}

@keyframes ds-hero-in {
  to {
    opacity: 1;
    transform: none;
    filter: blur(0);
  }
}

@keyframes ds-nebula-drift {
  0% {
    transform: translateY(0) scale(1);
    opacity: 0.85;
  }
  100% {
    transform: translateY(18px) scale(1.06);
    opacity: 1;
  }
}

@keyframes ds-marquee-up {
  0% {
    transform: translateY(0);
  }
  100% {
    transform: translateY(-50%);
  }
}

@keyframes ds-pulse {
  0%,
  100% {
    opacity: 0.4;
  }
  50% {
    opacity: 1;
  }
}

@media (prefers-reduced-motion: reduce) {
  .ds-enter,
  .ds-hero-nebula,
  .sim-marquee-track,
  .pulse-dot {
    animation: none;
    opacity: 1;
    transform: none;
    filter: none;
  }
}

@media (max-width: 860px) {
  .ds-demo-card,
  .ds-cmd-grid,
  .ds-window-body {
    grid-template-columns: 1fr;
  }
}
</style>
