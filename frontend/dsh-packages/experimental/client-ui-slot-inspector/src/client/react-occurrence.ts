/** Read rendered Slot and Factory occurrence data from Vue's component & VNode tree. */

/** One registration rendered inside a Slot occurrence. */
export interface SlotOccurrenceEntryInfo {
  /** List/keyed/hoc registration id, when declared. */
  readonly id?: string
  /** Keyed/hoc dispatch key, when declared. */
  readonly key?: string
  /** List or hoc ordering value, when declared. */
  readonly order?: number
  /** Shadowing priority, defaulting to 0. */
  readonly priority: number
  /** Owning Loader package, when present. */
  readonly module?: string
  /** Registrant recorded at registration time, when present. */
  readonly registrant?: string
}

/** Runtime-derived data for one rendered Slot occurrence. */
export interface SlotOccurrenceInfo {
  /** Occurrence family. */
  readonly type: 'slot'
  /** Owner props passed at the render call. */
  readonly renderProps: Readonly<object>
  /** Package that issued this occurrence's render call, when present. */
  readonly ownerModule?: string
  /** Registrations rendered in this occurrence. */
  readonly entries: readonly SlotOccurrenceEntryInfo[]
}

/** Runtime-derived data for one rendered Factory occurrence. */
export interface FactoryOccurrenceInfo {
  /** Occurrence family. */
  readonly type: 'factory'
  /** Input props passed at the render call. */
  readonly renderProps: Readonly<object>
  /** Package that issued this occurrence's render call, when present. */
  readonly ownerModule?: string
  /** Package owning the Factory definition, when present. */
  readonly module?: string
  /** Registrant of the Factory definition, when present. */
  readonly registrant?: string
}

/** Runtime-derived data for one rendered occurrence. */
export type ReactOccurrenceInfo = SlotOccurrenceInfo | FactoryOccurrenceInfo

interface VueVNodeLike {
  readonly props?: Record<string, unknown> | null
  readonly component?: VueComponentLike | null
  readonly children?: unknown
  readonly dynamicChildren?: readonly VueVNodeLike[] | null
}

interface VueComponentLike {
  readonly props?: Record<string, unknown> | null
  readonly parent?: VueComponentLike | null
  readonly subTree?: VueVNodeLike | null
  readonly vnode?: VueVNodeLike | null
  readonly isUnmounted?: boolean
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isObjectLike(value: unknown): value is object {
  return typeof value === 'object' && value !== null
}

function stringField(record: Record<string, unknown>, key: string): string | undefined {
  const value = record[key]
  return typeof value === 'string' && value !== '' ? value : undefined
}

function moduleOf(owner: Record<string, unknown>): string | undefined {
  return stringField(owner, 'module')
}

function objectField(record: Record<string, unknown>, key: string): Readonly<object> | undefined {
  const value = record[key]
  return isObjectLike(value) ? value : undefined
}

function componentOf(element: Element): VueComponentLike | undefined {
  const record = element as unknown as {
    readonly __vueParentComponent?: VueComponentLike | null
    readonly __vnode?: VueVNodeLike | null
  }
  if (record.__vueParentComponent != null) return record.__vueParentComponent
  if (record.__vnode?.component != null) return record.__vnode.component
  return undefined
}

function isSlotOutletProps(props: Record<string, unknown>): boolean {
  return typeof props['name'] === 'string' && isObjectLike(props['props']) && 'owner' in props
}

function isFactoryOutletProps(props: Record<string, unknown>): boolean {
  return typeof props['name'] === 'string' && isObjectLike(props['input']) && isRecord(props['caller'])
}

function isOutletVNode(vnode: VueVNodeLike): boolean {
  const vProps = vnode.props
  if (isRecord(vProps) && ('data-slot' in vProps || 'data-slot-factory' in vProps)) return true
  const cProps = vnode.component?.props
  return isRecord(cProps) && (isSlotOutletProps(cProps) || isFactoryOutletProps(cProps))
}

function pushVNodeChildren(stack: VueVNodeLike[], vnode: VueVNodeLike): void {
  if (vnode.component?.subTree != null) {
    stack.push(vnode.component.subTree)
  }
  if (Array.isArray(vnode.children)) {
    for (let i = vnode.children.length - 1; i >= 0; i -= 1) {
      const child: unknown = vnode.children[i]
      if (isRecord(child) && ('type' in child || 'component' in child || 'children' in child || 'props' in child)) {
        stack.push(child as VueVNodeLike)
      }
    }
  }
}

function entryInfo(entry: unknown): SlotOccurrenceEntryInfo | undefined {
  if (!isRecord(entry)) return undefined
  const options = isRecord(entry['options']) ? entry['options'] : {}
  const id = stringField(options, 'id')
  const key = stringField(options, 'key')
  const order = typeof options['order'] === 'number' ? options['order'] : undefined
  const priority = typeof options['priority'] === 'number' ? options['priority'] : 0
  const module = stringField(entry, 'module')
  const registrant = stringField(entry, 'registrant')
  return {
    priority,
    ...(id === undefined ? {} : { id }),
    ...(key === undefined ? {} : { key }),
    ...(order === undefined ? {} : { order }),
    ...(module === undefined ? {} : { module }),
    ...(registrant === undefined ? {} : { registrant }),
  }
}

function collectEntries(outlet: VueComponentLike): SlotOccurrenceEntryInfo[] {
  const entries: SlotOccurrenceEntryInfo[] = []
  const seenEntries = new WeakSet<object>()
  if (outlet.subTree == null) return entries
  const stack: VueVNodeLike[] = [outlet.subTree]
  let isRoot = true
  while (stack.length > 0) {
    const vnode = stack.pop()
    if (vnode === undefined) break
    if (!isRoot && isOutletVNode(vnode)) {
      continue
    }
    isRoot = false
    const cProps = vnode.component?.props
    if (isRecord(cProps) && 'owner' in cProps && 'slotName' in cProps) {
      const entry = cProps['owner']
      if (isObjectLike(entry) && !seenEntries.has(entry)) {
        seenEntries.add(entry)
        const info = entryInfo(entry)
        if (info !== undefined) entries.push(info)
      }
    }
    pushVNodeChildren(stack, vnode)
  }
  return entries
}

function findSlotOutlet(start: VueComponentLike, slotName: string): {
  readonly outlet: VueComponentLike
  readonly ownerProps: Readonly<object>
  readonly ownerModule?: string
} | undefined {
  for (let current: VueComponentLike | null | undefined = start; current != null; current = current.parent) {
    if (current.isUnmounted) continue
    const props = current.props
    if (!isRecord(props)) continue
    if (isSlotOutletProps(props) && props['name'] === slotName) {
      const ownerProps = objectField(props, 'props')
      if (ownerProps === undefined) continue
      const owner = props['owner']
      const ownerModule = isRecord(owner) ? moduleOf(owner) : undefined
      return {
        outlet: current,
        ownerProps,
        ...(ownerModule === undefined ? {} : { ownerModule }),
      }
    }
    if (slotName === 'root' && 'ownerProps' in props && isObjectLike(props['ownerProps'])) {
      return {
        outlet: current,
        ownerProps: props['ownerProps'],
      }
    }
  }
  return undefined
}

function findFactoryOutlet(start: VueComponentLike, name: string): {
  readonly outlet: VueComponentLike
  readonly inputProps: Readonly<object>
  readonly ownerModule?: string
} | undefined {
  for (let current: VueComponentLike | null | undefined = start; current != null; current = current.parent) {
    if (current.isUnmounted) continue
    const props = current.props
    if (!isRecord(props)) continue
    if (props['name'] === name && isFactoryOutletProps(props)) {
      const inputProps = objectField(props, 'input')
      if (inputProps === undefined) continue
      const caller = props['caller']
      const ownerModule = isRecord(caller) ? moduleOf(caller) : undefined
      return {
        outlet: current,
        inputProps,
        ...(ownerModule === undefined ? {} : { ownerModule }),
      }
    }
  }
  return undefined
}

function findFactoryDefinition(outlet: VueComponentLike, name: string): Record<string, unknown> | undefined {
  if (outlet.subTree == null) return undefined
  const stack: VueVNodeLike[] = [outlet.subTree]
  let isRoot = true
  while (stack.length > 0) {
    const vnode = stack.pop()
    if (vnode === undefined) break
    if (!isRoot && isOutletVNode(vnode)) continue
    isRoot = false
    const cProps = vnode.component?.props
    if (isRecord(cProps) && cProps['factory'] === true) {
      const definition = cProps['owner']
      if (isRecord(definition) && definition['name'] === name && typeof definition['scope'] === 'string') {
        return definition
      }
    }
    pushVNodeChildren(stack, vnode)
  }
  return undefined
}

/**
 * Read occurrence data from the DOM anchor's Vue component tree.
 * @param element - Rendered `[data-slot]` or `[data-slot-factory]` anchor.
 * @returns Runtime-derived occurrence data, or undefined when the component layout is unavailable.
 */
export function readOccurrenceDetails(element: Element): ReactOccurrenceInfo | undefined {
  if (!element.isConnected) return undefined
  const component = componentOf(element)
  if (component === undefined) return undefined
  const factoryName = element.getAttribute('data-slot-factory')
  if (factoryName !== null && factoryName !== '') {
    const outlet = findFactoryOutlet(component, factoryName)
    if (outlet === undefined) return undefined
    const definition = findFactoryDefinition(outlet.outlet, factoryName)
    const module = definition === undefined ? undefined : moduleOf(definition)
    const registrant = definition === undefined ? undefined : stringField(definition, 'registrant')
    return {
      type: 'factory',
      renderProps: outlet.inputProps,
      ...(outlet.ownerModule === undefined ? {} : { ownerModule: outlet.ownerModule }),
      ...(module === undefined ? {} : { module }),
      ...(registrant === undefined ? {} : { registrant }),
    }
  }
  const slotName = element.getAttribute('data-slot')
  if (slotName === null || slotName === '') return undefined
  const context = findSlotOutlet(component, slotName)
  if (context === undefined) return undefined
  return {
    type: 'slot',
    renderProps: context.ownerProps,
    ...(context.ownerModule === undefined ? {} : { ownerModule: context.ownerModule }),
    entries: collectEntries(context.outlet),
  }
}
