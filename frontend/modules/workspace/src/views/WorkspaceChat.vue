<script setup lang="ts">
import { ref } from "vue";
import { useRouter } from "vue-router";
import { PageHeader } from "@eap/layout";
import { Badge, Button, Card, Input } from "@eap/ui";

const router = useRouter();
const prompt = ref("");
const messages = ref([
  {
    role: "assistant",
    text: "你好，这里是 EAP 使用入口（对话与代码）。可以开始描述任务，或切换到原型搭建器。",
  },
]);

function sendPrompt() {
  const content = prompt.value.trim();
  if (!content) return;
  messages.value.push({ role: "user", text: content });
  messages.value.push({
    role: "assistant",
    text: `已收到指令：「${content}」。控制面接入后将转发至 DSH 引擎执行并流式回传代码变更。`,
  });
  prompt.value = "";
}
</script>

<template>
  <div class="workspace-page">
    <PageHeader title="对话与代码工作区" description="类 Codex 的工程对话与代码协同入口">
      <template #actions>
        <Button variant="outline" size="sm" @click="router.push('/app/workspace/prototype')">
          切换至原型搭建器
        </Button>
      </template>
    </PageHeader>

    <div class="workspace-split">
      <Card class="chat-panel">
        <div class="chat-messages">
          <div v-for="(msg, i) in messages" :key="i" class="chat-msg" :class="msg.role">
            <Badge variant="outline">{{ msg.role === "user" ? "用户" : "Agent" }}</Badge>
            <p>{{ msg.text }}</p>
          </div>
        </div>
        <form class="chat-composer" @submit.prevent="sendPrompt">
          <Input v-model="prompt" placeholder="输入需求或代码任务…" />
          <Button type="submit">发送</Button>
        </form>
      </Card>

      <Card class="code-panel">
        <div class="code-head">工作区变更与代码预览</div>
        <pre
          class="code-preview"
        ><code>// 待接入控制面 /api/eap/* 后展示实时文件树与 Diff</code></pre>
      </Card>
    </div>
  </div>
</template>

<style scoped>
.workspace-page {
  padding: 20px;
}

.workspace-split {
  display: grid;
  grid-template-columns: 1.2fr 1fr;
  gap: 16px;
  min-height: 440px;
}

.chat-panel,
.code-panel {
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.chat-messages {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 10px;
  overflow-y: auto;
}

.chat-msg {
  padding: 10px 12px;
  border-radius: var(--eap-control-radius);
  background: var(--eap-soft);
  color: var(--eap-text);
  border: 1px solid var(--eap-border);
}

.chat-msg.user {
  background: var(--eap-accent-soft);
  border-color: var(--eap-accent-border);
}

.chat-msg p {
  margin: 6px 0 0;
  font-size: 14px;
}

.chat-composer {
  display: flex;
  gap: 8px;
}

.code-head {
  font-weight: 600;
  font-size: 14px;
}

.code-preview {
  flex: 1;
  margin: 0;
  padding: 12px;
  border-radius: 6px;
  background: #0f172a;
  color: #e2e8f0;
  font-size: 12px;
}
</style>
