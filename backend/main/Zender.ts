import { rUid } from "#lib/gen"
import { IAny } from "#types/LibTypes"
import { IZender } from "#types/SocketClientTypes"
import { sockets } from "./Sockets"

type Zend = Record<string, IAny>

export function zender(fromId: string, toId: string, type: string, s?: Zend): void {
  const data: IZender = {
    ...s,
    key: rUid(),
    from: fromId,
    type: type
  }

  sockets.send(toId, data)
}
