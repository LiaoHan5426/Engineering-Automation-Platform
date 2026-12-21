/** Copy dictionaries for the session-delete extension. */

export const NS = 'session-delete' as const

export const zh = {
  'menu.delete': '删除会话',
  'dialog.title': '删除会话',
  'dialog.description': '确定要永久删除会话“{title}”吗？此操作将从工作区移除该会话并删除磁盘上的 JSONL 记录，无法恢复。',
  'dialog.descriptionUntitled': '确定要永久删除该会话吗？此操作将从工作区移除该会话并删除磁盘上的 JSONL 记录，无法恢复。',
  'dialog.cancel': '取消',
  'dialog.confirm': '永久删除',
  'dialog.deleting': '正在删除…',
  'error.failed': '删除会话失败，请重试。',
  'toast.deleted': '已永久删除会话',
} as const

export type SessionDeleteKey = keyof typeof zh

export const en: Record<SessionDeleteKey, string> = {
  'menu.delete': 'Delete session',
  'dialog.title': 'Delete session',
  'dialog.description': 'Permanently delete "{title}"? This removes it from its workspace and deletes its on-disk JSONL log. This cannot be undone.',
  'dialog.descriptionUntitled': 'Permanently delete this session? This removes it from its workspace and deletes its on-disk JSONL log. This cannot be undone.',
  'dialog.cancel': 'Cancel',
  'dialog.confirm': 'Delete permanently',
  'dialog.deleting': 'Deleting…',
  'error.failed': 'Failed to delete session. Please try again.',
  'toast.deleted': 'Session permanently deleted',
}
