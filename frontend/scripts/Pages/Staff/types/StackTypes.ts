import { type IStackHierarchy } from "@/core/hierarchy"
import { StateManager } from "@/Pages/Staff/core/StateManager"
import { StackPrimary } from "@/Pages/Staff/main/StackPrimary"
import type { IAny } from "@/types/LibTypes"

export interface IPrimary {
  destroy(anim?: string): Promise<void> | void
  html: HTMLDivElement
  handleHistory(hierarchy: IStackHierarchy): Promise<void>
  updateSocket?(msg: IAny): void
}

export interface IPrimaryConfig {
  anim?: string
  king: StackPrimary
  manager: StateManager
}
