import type { IAny } from "@/types/LibTypes"
import type { IConvo, IMessage } from "@/types/ServiceTypes"
import db from "../data/db"

type SocketFunc = (msg: IAny) => void

type ISocketCollection = Record<string, SocketFunc>

const SocketCollection: ISocketCollection = {
  bill_update: (msg) => {
    db.bills.update(msg)
  },
  order_update: (msg) => {
    db.orders.update(msg)
  },
  chat_message: (msg) => {
    const roomId = msg.roomId as string | undefined
    if (!roomId) return

    const existingConvo = db.convo.find(roomId)
    const roomUserId = existingConvo?.userId || (msg.roomUserId as string | undefined)

    if (roomUserId !== db.me.id) return

    const lastMessage: IMessage = {
      id: msg.id,
      userId: msg.userId,
      roomId,
      fileUrl: msg.fileUrl,
      fileName: msg.fileName,
      text: msg.text,
      readers: msg.readers || [],
      createdAt: msg.createdAt || new Date()
    }

    const updatedConvo: IConvo = existingConvo
      ? {
          ...existingConvo,
          lastMessage,
          updatedAt: lastMessage.createdAt
        }
      : {
          _id: roomId,
          id: roomId,
          userId: db.me.id,
          roomType: msg.roomType || "support",
          roomName: msg.roomName || `Support-${roomId}`,
          updatedAt: lastMessage.createdAt,
          unreads: 0,
          lastMessage
        }

    db.convo.update(updatedConvo)
  }
}

export function socketHandler(msg: IAny): void {
  const msgType = msg.type

  if (!SocketCollection[msgType]) return

  SocketCollection[msgType](msg)
}
