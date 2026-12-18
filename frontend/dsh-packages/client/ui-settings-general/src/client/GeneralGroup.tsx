/** Group bodies render their declared preferences without duplicating card chrome. */
import { defineComponent } from 'vue'
import type { PropsRenderSlots, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { SettingsGeneralGroupItemSlot } from '@deepseek-ai/dsh-client-ui-settings/client'

type GroupProps<K extends 'settings.general.item' | SettingsGeneralGroupItemSlot> = PropsRuntime<'settings.general.group'> & PropsRenderSlots<K>

function createGroup<K extends 'settings.general.item' | SettingsGeneralGroupItemSlot>(slotName: K) {
  return defineComponent((props: GroupProps<K>) => {
    return () => (props.renderSlot as unknown as (key: K, props: object) => ReturnType<GroupProps<'settings.general.item'>['renderSlot']>)(slotName, {})
  }, { props: ['renderSlot'], inheritAttrs: false })
}

export const GeneralGroup = createGroup('settings.general.item')
export const DisplayGroup = createGroup('settings.general.group.display.item')
export const InteractionGroup = createGroup('settings.general.group.interaction.item')
export const NotificationsGroup = createGroup('settings.general.group.notifications.item')
export const DataGroup = createGroup('settings.general.group.data.item')
export const UpdatesGroup = createGroup('settings.general.group.updates.item')
