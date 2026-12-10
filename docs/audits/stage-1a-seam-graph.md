# Stage 1A: Seam Service Graph & LK-26 Residuals

Discovered **115** Cordis `Service` / `ctx.provide` definitions across `frontend/packages/`.

## 1. LK-26 Version Alignment Check

```json
{
  "ui-sidebar-documentpreview_vite": {
    "exists": true,
    "has_rolldown_runtime_ref": false
  },
  "directory_pickers": {
    "browse_exists": true,
    "native_exists": true,
    "auto_exists": true
  },
  "remote_connection_packages": [],
  "typert_exists": true
}
```

## 2. Discovered Cordis Services / Providers

| Package | Service / Provide | File |
|---|---|---|
| `account/deepseek-auth` | `DeepSeekAuth` | `packages/account/deepseek-auth/src/index.ts` |
| `api/gateway` | `ClientRemoteService` | `packages/api/gateway/src/client/index.ts` |
| `api/gateway` | `RemoteNamespaceService` | `packages/api/gateway/src/client/index.ts` |
| `api/gateway` | `TypertGatewayService` | `packages/api/gateway/src/index.ts` |
| `api/job-controller` | `ClientJobs` | `packages/api/job-controller/src/client/service.ts` |
| `api/remote-access` | `ClientRemoteAccessService` | `packages/api/remote-access/src/client/mount.ts` |
| `api/terminal-controller` | `ClientTerminals` | `packages/api/terminal-controller/src/client/index.ts` |
| `api/workspace-controller` | `WorkspaceController` | `packages/api/workspace-controller/src/client/service.ts` |
| `attachment/attachment` | `AttachmentStore` | `packages/attachment/attachment/src/index.ts` |
| `boot/app-boot` | `dshHomePath` | `packages/boot/app-boot/src/index.ts` |
| `boot/app-boot` | `dshPath` | `packages/boot/app-boot/src/index.ts` |
| `boot/app-boot` | `PluginPackages` | `packages/boot/app-boot/src/profile-resolution/service.ts` |
| `boot/cmdline` | `cmdlineArgs` | `packages/boot/cmdline/src/index.ts` |
| `boot/cmdline` | `appExit` | `packages/boot/cmdline/src/index.ts` |
| `boot/cmdline` | `appReady` | `packages/boot/cmdline/src/index.ts` |
| `boot/config-editor` | `ConfigEditor` | `packages/boot/config-editor/src/index.ts` |
| `boot/hmr` | `Hmr` | `packages/boot/hmr/src/index.ts` |
| `browser-use/browser-use` | `BrowserUseRegistry` | `packages/browser-use/browser-use/src/index.ts` |
| `bundle/web-app` | `webApp` | `packages/bundle/web-app/src/index.ts` |
| `client/connection` | `ConnectionAuthentication` | `packages/client/connection/src/authentication.ts` |
| `client/connection` | `connection` | `packages/client/connection/src/client/index.ts` |
| `client/connection` | `HostConnectionService` | `packages/client/connection/src/rpc-host.ts` |
| `client/file-upload` | `FileUploadRuntime` | `packages/client/file-upload/src/client/runtime.ts` |
| `client/locale` | `locale` | `packages/client/locale/src/client/index.ts` |
| `client/modules` | `ClientModuleRegistry` | `packages/client/modules/src/index.ts` |
| `client/product-analytics` | `DesktopAnalytics` | `packages/client/product-analytics/src/client/index.ts` |
| `client/script-realm` | `ScriptRealmRegistry` | `packages/client/script-realm/src/client/index.ts` |
| `client/shortcuts` | `ShortcutsService` | `packages/client/shortcuts/src/client/index.ts` |
| `client/ui-renderer-vue` | `SlotRegistry` | `packages/client/ui-renderer-vue/src/client/registry.ts` |
| `compaction/compaction` | `CompactionEngine` | `packages/compaction/compaction/src/index.ts` |
| `compaction/compaction-tool-result-pruner` | `ToolResultPruner` | `packages/compaction/compaction-tool-result-pruner/src/index.ts` |
| `computer-use/computer-use` | `ComputerUseRegistry` | `packages/computer-use/computer-use/src/index.ts` |
| `connector/cli-account` | `CliAccounts` | `packages/connector/cli-account/src/index.ts` |
| `connector/upstream-skills` | `UpstreamSkills` | `packages/connector/upstream-skills/src/index.ts` |
| `context/file-reference` | `FileReferenceService` | `packages/context/file-reference/src/index.ts` |
| `core/agent` | `AgentRegistry` | `packages/core/agent/src/index.ts` |
| `core/agent-default-model` | `AgentDefaultModelConfig` | `packages/core/agent-default-model/src/index.ts` |
| `core/agent-loop` | `AgentLoop` | `packages/core/agent-loop/src/index.ts` |
| `core/session` | `SessionStore` | `packages/core/session/src/index.ts` |
| `core/system-prompt` | `SystemPrompt` | `packages/core/system-prompt/src/index.ts` |
| `core/tools` | `ToolsService` | `packages/core/tools/src/index.ts` |
| `credentials/authorization` | `AuthorizationService` | `packages/credentials/authorization/src/index.ts` |
| `credentials/credentials` | `CredentialProvider` | `packages/credentials/credentials/src/index.ts` |
| `deliverables/workspace-changes` | `workspaceChanges` | `packages/deliverables/workspace-changes/src/index.ts` |
| `experimental/forge` | `ForgeService` | `packages/experimental/forge/src/index.ts` |
| `experimental/forge-session` | `ForgeSessionService` | `packages/experimental/forge-session/src/index.ts` |
| `experimental/inspector` | `inspector` | `packages/experimental/inspector/src/client/plugin.ts` |
| `experimental/speech-to-text` | `SpeechToText` | `packages/experimental/speech-to-text/src/index.ts` |
| `experimental/timeline` | `TimelineStorage` | `packages/experimental/timeline/src/storage.ts` |
| `experimental/translator` | `Translator` | `packages/experimental/translator/src/index.ts` |
| `experimental/webhook` | `WebhookRuntime` | `packages/experimental/webhook/src/index.ts` |
| `experimental/worktree` | `WorktreeService` | `packages/experimental/worktree/src/index.ts` |
| `extensions/cordis-client-runner` | `dynamicCordisRunner` | `packages/extensions/cordis-client-runner/src/client/index.ts` |
| `extensions/cordis-client-runner` | `cordisInspect` | `packages/extensions/cordis-client-runner/src/client/inspect-registry.ts` |
| `extensions/cordis-host-runner` | `CordisInspectRegistryService` | `packages/extensions/cordis-host-runner/src/inspect-registry.ts` |
| `extensions/tool-cordis` | `ConnectionAuthentication` | `packages/extensions/tool-cordis/src/api-catalog.ts` |
| `extensions/tool-cordis` | `SystemPrompt` | `packages/extensions/tool-cordis/src/api-catalog.ts` |
| `extensions/tool-cordis` | `ToolsService` | `packages/extensions/tool-cordis/src/api-catalog.ts` |
| `fs/fs` | `FileSystem` | `packages/fs/fs/src/index.ts` |
| `host/directory-picker` | `DirectoryPicker` | `packages/host/directory-picker/src/index.ts` |
| `host/product-telemetry-otel` | `ProductTelemetry` | `packages/host/product-telemetry-otel/src/index.ts` |
| `host/webserver` | `WebServer` | `packages/host/webserver/src/index.ts` |
| `interaction/user-approval` | `ApprovalService` | `packages/interaction/user-approval/src/index.ts` |
| `jobs/jobs` | `JobRegistry` | `packages/jobs/jobs/src/index.ts` |
| `llm/deepseek-llm-api-extensions` | `DeepSeekLlmApiExtensionRegistry` | `packages/llm/deepseek-llm-api-extensions/src/index.d.ts` |
| `llm/token-meter` | `TokenMeter` | `packages/llm/token-meter/src/index.ts` |
| `lsp/lsp` | `Lsp` | `packages/lsp/lsp/src/index.ts` |
| `mcp/mcp-account` | `McpAccounts` | `packages/mcp/mcp-account/src/index.ts` |
| `mcp/mcp-client` | `McpClientHost` | `packages/mcp/mcp-client/src/host.ts` |
| `mcp/mcp-resources` | `McpResourceRuntime` | `packages/mcp/mcp-resources/src/index.ts` |
| `plan/plan-mode` | `PlanModeController` | `packages/plan/plan-mode/src/index.ts` |
| `ptc-runtime/ptc-runtime` | `PtcRuntime` | `packages/ptc-runtime/ptc-runtime/src/index.ts` |
| `sandbox/sandbox` | `SandboxProvider` | `packages/sandbox/sandbox/src/index.ts` |
| `sandbox/sandbox-policy` | `SandboxPolicyService` | `packages/sandbox/sandbox-policy/src/index.ts` |
| `sdk/server` | `sdkSessionActivation` | `packages/sdk/server/src/index.ts` |
| `session/session-log-deepseek` | `SessionLogDeepSeekService` | `packages/session/session-log-deepseek/src/index.ts` |
| `session/session-persistence` | `SessionPersistence` | `packages/session/session-persistence/src/index.ts` |
| `session/session-projection` | `SessionProjectionRegistry` | `packages/session/session-projection/src/index.ts` |
| `session/session-projection-cache` | `SessionProjectionCache` | `packages/session/session-projection-cache/src/index.ts` |
| `session/session-telemetry` | `SessionTelemetryBackend` | `packages/session/session-telemetry/src/index.ts` |
| `session/session-title` | `SessionTitleService` | `packages/session/session-title/src/index.ts` |
| `session/working-directory` | `WorkingDirectoryService` | `packages/session/working-directory/src/index.ts` |
| `session-query/session-log-export` | `sessionLogDownload` | `packages/session-query/session-log-export/src/client/index.ts` |
| `session-query/session-query` | `SessionQueryEngine` | `packages/session-query/session-query/src/index.ts` |
| `settings/settings` | `SettingsForms` | `packages/settings/settings/src/index.ts` |
| `shell/shell` | `ShellExecutor` | `packages/shell/shell/src/index.ts` |
| `shell/shell-env` | `ShellEnvRegistry` | `packages/shell/shell-env/src/index.ts` |
| `skill/skill` | `SkillRegistry` | `packages/skill/skill/src/index.ts` |
| `spill/spill` | `SpillStore` | `packages/spill/spill/src/index.ts` |
| `ssh/ssh` | `SshConnection` | `packages/ssh/ssh/src/index.ts` |
| `storage/storage` | `Storage` | `packages/storage/storage/src/index.ts` |
| `subagent/tool-subagent` | `SubagentModelSelectionConfig` | `packages/subagent/tool-subagent/src/model-selection-settings.ts` |
| `subprocess/subprocess` | `SubprocessRuntime` | `packages/subprocess/subprocess/src/index.ts` |
| `telemetry/otel` | `OTel` | `packages/telemetry/otel/src/index.ts` |
| `terminal/terminal` | `TerminalSessionService` | `packages/terminal/terminal/src/index.ts` |
| `vue-ui/chat` | `UiConversation` | `packages/vue-ui/chat/ui-conversation/src/client/conversation/assembly.ts` |
| `vue-ui/chat` | `ConversationController` | `packages/vue-ui/chat/ui-conversation/src/client/service.ts` |
| `vue-ui/chat` | `feedbackUi` | `packages/vue-ui/chat/ui-message-feedback/src/client/index.ts` |
| `vue-ui/chat` | `UiSession` | `packages/vue-ui/chat/ui-session/src/client/index.ts` |
| `vue-ui/chat` | `UiSessionStatus` | `packages/vue-ui/chat/ui-session-status/src/client/status.ts` |
| `vue-ui/plugins` | `CommandUiRuntime` | `packages/vue-ui/plugins/ui-commands/src/client/service.ts` |
| `vue-ui/plugins` | `contextMenus` | `packages/vue-ui/plugins/ui-context-menu/src/client/index.ts` |
| `vue-ui/plugins` | `chatFileMentions` | `packages/vue-ui/plugins/ui-deliverables/src/client/index.ts` |
| `vue-ui/plugins` | `InputTriggerService` | `packages/vue-ui/plugins/ui-input-trigger/src/client/service.ts` |
| `vue-ui/plugins` | `ModelDirectoryResolver` | `packages/vue-ui/plugins/ui-model-selection/src/client/service.ts` |
| `vue-ui/plugins` | `pluginChanges` | `packages/vue-ui/plugins/ui-plugin-manager/src/client/index.ts` |
| `vue-ui/settings` | `ConfigForms` | `packages/vue-ui/settings/ui-settings/src/client/config-form.ts` |
| `vue-ui/settings` | `SettingsSchemaService` | `packages/vue-ui/settings/ui-settings/src/client/schema.ts` |
| `vue-ui/settings` | `accountUi` | `packages/vue-ui/settings/ui-settings-account/src/client/index.ts` |
| `vue-ui/theme` | `theme` | `packages/vue-ui/theme/src/client/index.ts` |
| `vue-ui/workspace` | `fileActions` | `packages/vue-ui/workspace/ui-file-actions/src/client/index.ts` |
| `vue-ui/workspace` | `fileDrag` | `packages/vue-ui/workspace/ui-file-drag/src/client/index.ts` |
| `vue-ui/workspace` | `UiWorkspaceService` | `packages/vue-ui/workspace/ui-workspace/src/client/navigation.ts` |
| `workflow/workflow` | `WorkflowEngine` | `packages/workflow/workflow/src/index.ts` |
| `workspace/workspace` | `WorkspaceRegistry` | `packages/workspace/workspace/src/index.ts` |
