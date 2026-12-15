/** Shared account picture with an icon fallback for missing or unavailable images. */
import { defineComponent, h, type PropType } from 'vue'
import { IconUserOutlineMedium } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { AccountAvatarSnapshot } from './account-avatar.ts'
import css from './AccountAvatar.module.css'

/**
 * Render a decorative avatar next to the account identity.
 * @param props - shared browser load outcome and rendered-image failure reporter; absent data uses the default icon.
 * @returns picture or the default account icon.
 */
export const AccountAvatar = defineComponent({
  name: 'AccountAvatar',
  props: {
    avatar: { type: Object as PropType<AccountAvatarSnapshot | undefined>, default: undefined },
    avatarFailed: { type: Function as PropType<(snapshot: AccountAvatarSnapshot) => void>, required: true },
  },
  setup(props) {
    return () => {
      const avatar = props.avatar
      return avatar?.status === 'ready'
        ? h('img', {
          class: css.image,
          src: avatar.url,
          alt: '',
          referrerpolicy: 'no-referrer',
          onError: () => { props.avatarFailed(avatar) },
        })
        : h(IconUserOutlineMedium, { size: 16 })
    }
  },
})
