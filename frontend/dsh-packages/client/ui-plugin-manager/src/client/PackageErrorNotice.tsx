/** Package failure notices with collapsible diagnostics when more detail is available. */
import { defineComponent, h } from 'vue'
import type { ManagementError } from '@deepseek-ai/dsh-api-remotes/client'
import { IconChevronDownOutlineRegular, IconWarningOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { PluginManagerLocaleKey } from './locales.ts'
import { managementText, type Translate } from './presentation.ts'
import css from './PluginManagerPage.module.css'

const SUMMARY_KEYS = new Map<ManagementError['code'], PluginManagerLocaleKey>([
  ['incompatible-version', 'packageErrorVersion'],
  ['operation-error', 'packageErrorRead'],
])

export const PackageErrorNotice = defineComponent(
  (props: {
    readonly error: ManagementError
    readonly t: Translate
    readonly canUninstall?: boolean
  }) => {
    return () => {
      const canUninstall = props.canUninstall ?? true
      const key = SUMMARY_KEYS.get(props.error.code)
      const diagnostic = managementText(props.error, props.t, canUninstall)
      const shortReason = props.error.code === 'not-bundle' ? props.t('packageErrorBundle') : diagnostic
      const summary = key === undefined ? diagnostic : props.t(key)
      return h(
        'div',
        { class: `${css.failure} ${css.packageError}`, 'data-package-error': props.error.code },
        [
          h(IconWarningOutlineRegular, { className: css.failureIcon, 'aria-hidden': 'true' }),
          props.error.code === 'not-bundle' || props.error.code === 'unsupported-platform'
            ? h('p', { class: css.failureText, role: 'status' }, shortReason)
            : h('details', { class: css.packageErrorDetails }, [
                h('summary', { class: css.packageErrorSummary }, [
                  h('span', { class: css.failureText, role: 'status' }, summary),
                  h('span', { class: css.detailsToggle }, [
                    h('span', { class: css.packageErrorShow }, props.t('packageErrorShow')),
                    h('span', { class: css.packageErrorHide }, props.t('packageErrorHide')),
                    h(IconChevronDownOutlineRegular, { className: css.detailsChevron, 'aria-hidden': 'true' }),
                  ]),
                ]),
                h('div', { class: css.packageErrorBody }, [
                  h('p', { class: css.packageErrorDiagnostic }, diagnostic),
                ]),
              ]),
        ],
      )
    }
  },
  { props: ['error', 't', 'canUninstall'] },
)
