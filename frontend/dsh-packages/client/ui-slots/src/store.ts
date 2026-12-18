/** Slot-facing Vue store contracts: selector hooks return Readonly<ShallowRef<Selected>>. */
import type { ShallowRef } from 'vue'
import type { BakedActions, StoreHandle } from '@deepseek-ai/dsh-client-store'

export type {
  ActionsDecl,
  BakedActions,
  BoundActions,
  DefineStore,
  HandleOf,
  StoreDecl,
  StoreFactory,
  StoreHandle,
  StoreInstance,
  StoreSpec,
} from '@deepseek-ai/dsh-client-store'

/** Selector hook over an immutable snapshot source (Vue ShallowRef). */
export type SnapshotSelectorHook<Snapshot> = {
  (): Readonly<ShallowRef<Snapshot>>
  <Selected>(
    selector: (value: Snapshot) => Selected,
    equal?: (left: Selected, right: Selected) => boolean,
  ): Readonly<ShallowRef<Selected>>
}

/** Selector hook over an optional snapshot source (Vue ShallowRef). */
export type MaybeSnapshotSelectorHook<Snapshot> = {
  (): Readonly<ShallowRef<Snapshot | undefined>>
  <Selected>(
    selector: (value: Snapshot) => Selected,
    equal?: (left: Selected, right: Selected) => boolean,
  ): Readonly<ShallowRef<Selected | undefined>>
}

/** Component-side store share: `useStore` (Vue ShallowRef) + `actions`. */
export type PropsStore<H> = H extends StoreHandle<infer T, infer A>
  ? { useStore: SnapshotSelectorHook<T>; actions: BakedActions<T, A> }
  : object
