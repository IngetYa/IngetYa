import type { IAny } from "@/types/LibTypes"
import type { IConvo, IMessage } from "@/types/ServiceTypes"
import db from "../data/db"

type SocketFunc = (msg: IAny) => void

type ISocketCollection = Record<string, SocketFunc>

const SocketCollection: ISocketCollection = {
  chat_message: (msg) => {
    const roomId = msg.roomId as string | undefined
    if (!roomId) return

    const existingConvo = db.convo.find(roomId)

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
          userId: msg.roomUserId || msg.userId,
          userName: msg.userName,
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
