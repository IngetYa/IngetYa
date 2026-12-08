import { type IStackHierarchy } from "@/core/hierarchy"
import { STATENUM } from "@/types/LibTypes"

export function getState(older: IStackHierarchy, newer: IStackHierarchy): STATENUM {
  const oldRoot = older.root
  const oldSection = older.section
  const _oldSub = older.sub

  const newRoot = newer.root
  const newSection = newer.section
  const _newSub = newer.sub

  if (oldRoot === "explore") {
    if (newRoot !== "explore") return STATENUM.FORWARD

    if (oldSection === "buy") {
      if (newSection === "buy") return STATENUM.REPLACE
    }

    if (newSection === "buy") return STATENUM.FORWARD

    if (oldSection === "talk") {
      if (newSection === "talk") return STATENUM.REPLACE
    }

    if (newSection === "talk") return STATENUM.FORWARD
  }

  if (oldRoot === "orders") {
    if (newRoot === "explore") return STATENUM.BACK

    if (oldSection === "pay") {
      if (newSection === "pay") return STATENUM.REPLACE
    }

    if (newSection === "pay") return STATENUM.FORWARD

    if (oldSection === "plan") {
      if (newSection === "plan") return STATENUM.REPLACE
    }

    if (newSection === "plan") return STATENUM.FORWARD

    if (oldSection === "customize") {
      if (newSection === "customize") return STATENUM.REPLACE
    }

    if (newSection === "customize") return STATENUM.FORWARD
  }

  if (oldRoot === "bills") {
    if (newRoot === "explore") return STATENUM.BACK

    if (oldSection === "peek") {
      if (newSection === "peek") return STATENUM.REPLACE
    }

    if (newSection === "peek") return STATENUM.FORWARD
  }

  if (oldRoot === "me") {
    if (newRoot === "explore") return STATENUM.BACK
  }

  if (oldRoot === "chats") {
    if (newRoot === "explore") return STATENUM.BACK

    if (oldSection === "room") {
      if (newSection === "room") return STATENUM.REPLACE
    }

    if (newSection === "room") return STATENUM.FORWARD
  }

  return STATENUM.REPLACE
}
