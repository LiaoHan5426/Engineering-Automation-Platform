<script setup lang="ts">
import { computed, ref } from "vue";
import { useRouter } from "vue-router";
import { PageHeader } from "@eap/layout";
import { Badge, Button, Card, Input, Label } from "@eap/ui";

interface CanvasNode {
  id: string;
  kind: "button" | "input" | "card" | "search-bar";
  label: string;
  placeholder?: string;
}

const router = useRouter();
const nodes = ref<CanvasNode[]>([
  { id: "n1", kind: "search-bar", label: "查询工具栏", placeholder: "输入关键词筛选…" },
  { id: "n2", kind: "card", label: "数据概览卡片" },
]);
const selectedId = ref<string>("n1");
const handoffNotice = ref("");

const selectedNode = computed(() => nodes.value.find((n) => n.id === selectedId.value) ?? null);

function addPaletteItem(kind: CanvasNode["kind"], label: string) {
  const id = `n${Date.now()}`;
  nodes.value.push({
    id,
    kind,
    label,
    ...(kind === "input" || kind === "search-bar" ? { placeholder: "请输入…" } : {}),
  });
  selectedId.value = id;
}

function commitHandoff() {
  handoffNotice.value = `已冻结 ${nodes.value.length} 个 @eap/ui 原型节点，准备跳转 DSH 工作台执行开发交接。`;
  void router.push("/app/workbench");
}
</script>

<template>
  <div class="proto-page">
    <PageHeader
      title="原型搭建器（Axure RP 式）"
      description="基于 @eap/ui 基础组件与组合组件所见即所得编排原型，并支持交接开发"
    >
      <template #actions>
        <Button size="sm" @click="commitHandoff">提交交接 → 工作台</Button>
      </template>
    </PageHeader>
    <p v-if="handoffNotice" class="proto-notice">{{ handoffNotice }}</p>

    <div class="proto-studio">
      <Card class="proto-palette">
        <h3>@eap/ui 组件库</h3>
        <Button variant="outline" size="sm" @click="addPaletteItem('button', '主要按钮')">
          + Button 按钮
        </Button>
        <Button variant="outline" size="sm" @click="addPaletteItem('input', '文本输入框')">
          + Input 输入框
        </Button>
        <Button variant="outline" size="sm" @click="addPaletteItem('card', '业务卡片容器')">
          + Card 容器
        </Button>
        <h3>组合组件</h3>
        <Button variant="secondary" size="sm" @click="addPaletteItem('search-bar', '查询工具栏')">
          + 查询工具栏（Input+Button）
        </Button>
      </Card>

      <Card class="proto-canvas">
        <div class="canvas-head">画布预览（点击节点编辑属性）</div>
        <div class="canvas-area">
          <div
            v-for="node in nodes"
            :key="node.id"
            class="canvas-node"
            :class="{ 'is-selected': selectedId === node.id }"
            @click="selectedId = node.id"
          >
            <Badge variant="outline" class="node-tag">{{ node.kind }}</Badge>
            <Button v-if="node.kind === 'button'">{{ node.label }}</Button>
            <Input v-else-if="node.kind === 'input'" :placeholder="node.placeholder" />
            <div v-else-if="node.kind === 'search-bar'" class="composite-search">
              <Input :placeholder="node.placeholder" />
              <Button>{{ node.label }}</Button>
            </div>
            <Card v-else class="nested-card">{{ node.label }}</Card>
          </div>
        </div>
      </Card>

      <Card class="proto-inspector">
        <h3>属性面板</h3>
        <div v-if="selectedNode" class="inspector-fields">
          <Label>组件文本</Label>
          <Input v-model="selectedNode.label" />
          <template v-if="selectedNode.placeholder !== undefined">
            <Label>占位提示</Label>
            <Input v-model="selectedNode.placeholder" />
          </template>
        </div>
        <p v-else class="empty-tip">请在画布选择一个节点</p>
      </Card>
    </div>
  </div>
</template>

<style scoped>
.proto-page {
  padding: 20px;
}

.proto-notice {
  padding: 10px 14px;
  border-radius: var(--eap-control-radius);
  background: var(--eap-success-soft);
  color: var(--eap-success);
  border: 1px solid var(--eap-success-border);
  font-size: 13px;
  margin-bottom: 14px;
}

.proto-studio {
  display: grid;
  grid-template-columns: 220px 1fr 240px;
  gap: 14px;
  min-height: 460px;
}

.proto-palette,
.proto-canvas,
.proto-inspector {
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.proto-palette h3,
.proto-inspector h3,
.canvas-head {
  font-size: 13px;
  font-weight: 600;
  margin: 4px 0;
}

.canvas-area {
  flex: 1;
  border: 1px dashed var(--eap-border);
  border-radius: var(--eap-control-radius);
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  background: var(--eap-bg);
}

.canvas-node {
  padding: 10px;
  border-radius: var(--eap-control-radius);
  border: 1px solid var(--eap-border);
  background: var(--eap-surface);
  color: var(--eap-text);
  cursor: pointer;
}

.canvas-node.is-selected {
  border-color: var(--eap-accent);
}

.node-tag {
  margin-bottom: 6px;
}

.composite-search {
  display: flex;
  gap: 8px;
}

.nested-card {
  padding: 12px;
}

.inspector-fields {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.empty-tip {
  color: var(--eap-muted);
  font-size: 13px;
}
</style>
