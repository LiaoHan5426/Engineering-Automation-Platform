/** The request to allow the build scripts pnpm blocked, shown by a failed installation or update. */
import { defineComponent, h, useId } from 'vue'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { Translate } from './presentation.ts'
import css from './PluginManagerPage.module.css'

export const BuildApproval = defineComponent((props: {
  readonly names: readonly string[]
  readonly t: Translate
  readonly onApprove: () => void
}) => {
  const titleId = useId()
  return () => h('section', { class: css.approval, role: 'group', 'aria-labelledby': titleId, 'data-install-approval': '' }, [
    h('h3', { id: titleId, class: css.approvalTitle }, props.t('installApprovalTitle')),
    h('p', { class: css.approvalText }, props.t('installApprovalDescription')),
    h('ul', { class: css.approvalList }, props.names.map(name => h('li', { key: name }, [h('code', null, name)]))),
    h('p', { class: css.approvalText }, props.t('installApprovalConsequence')),
    h('p', { class: css.approvalCaution }, props.t('installApprovalCaution')),
    h(Button, { variant: 'primary', class: css.wide, onClick: props.onApprove }, { default: () => props.t('installApproveAndRetry') }),
  ])
}, { props: ['names', 't', 'onApprove'], inheritAttrs: false })
