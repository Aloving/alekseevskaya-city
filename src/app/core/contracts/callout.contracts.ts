/**
 * Domain-agnostic callout leader-line & modal navigation contracts.
 * `entityKey` enforces strict 1:1 anchoring so background collections can never hijack the leader line.
 */

export interface CalloutTarget {
  readonly entityKey: string;
  readonly lat: number;
  readonly lon: number;
  readonly color: string;
  readonly npcId?: string;
}

export interface CalloutCardAnchor {
  readonly left: number;
  readonly attachY: number;
}

export interface ModalNavEntry<TEntity = unknown, TTab extends string = string> {
  readonly key: string;
  readonly entity: TEntity;
  readonly label: string;
  readonly icon: string;
  readonly threadTab?: TTab;
}
