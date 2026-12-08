import type { IAny } from "@/types/LibTypes"
import db from "../data/db"

type SocketFunc = (msg: IAny) => void

type ISocketCollection = Record<string, SocketFunc>

const SocketCollection: ISocketCollection = {
  bill_update: (msg) => {
    db.bills.update(msg)
  },
  order_update: (msg) => {
    db.orders.update(msg)
  }
}

export function socketHandler(msg: IAny): void {
  const msgType = msg.type

  if (!SocketCollection[msgType]) return

  SocketCollection[msgType](msg)
}
