import cfg from "#cfg"
import bot from "#core/bot"
import { verifyFileExists } from "#core/s3"
import { rUid } from "#lib/gen"
import shared from "#lib/shared"
import { PaginatedMessagesResult, PaginatedRoomsResult, paginateMessages, paginateRooms } from "#main/PaginateDoc"
import { sockets } from "#main/Sockets"
import { zender } from "#main/Zender"
import MessageModel from "#models/MessageModel"
import OrderModel from "#models/OrderModel"
import RoomModel from "#models/RoomModel"
import UserModel from "#models/UserModel"
import { IResTemp } from "#types/LibTypes"
import { ChatRoomType, IConvo, IMessage } from "#types/ServiceTypes"
import { ChannelType, TextChannel, Webhook, WebhookMessageCreateOptions } from "discord.js"

interface IMessageRaw {
  text?: string
  tempId: string
  fileKey?: string
}

export async function sendUserChatMessage(uid: string, roomId: string, s: IMessageRaw, isStaff?: boolean): Promise<IResTemp> {
  if (!s) return { status: 400 }
  if (!s.tempId || (!s.text && !s.fileKey)) return { status: 400 }
  if (s.text && typeof s.text !== "string") return { status: 400 }
  if (s.fileKey && typeof s.fileKey !== "string") return { status: 400 }
  if (s.tempId && typeof s.tempId !== "string") return { status: 400 }

  const text = s.text

  if (text && text.length > 3000) {
    return { status: 400, code: "message_too_long" }
  }

  const file = s.fileKey

  let filename: undefined | string = undefined

  if (file) {
    const fileExists = await verifyFileExists(file)

    if (!fileExists) {
      return { status: 400, code: "message_file_not_found" }
    }

    filename = fileExists
  }

  if ((!text || text.length < 1) && !file) {
    return { status: 400 }
  }

  const chatId = rUid()

  const chatData: Partial<IMessage> = {
    id: chatId,
    text,
    userId: uid,
    roomId,
    readers: [],
    createdAt: Date.now()
  }

  if (s.fileKey) {
    chatData.fileUrl = `${cfg.PUBLIC_BUCKET}/${s.fileKey}`
    chatData.fileKey = s.fileKey
    chatData.fileName = filename
  }

  const order = await OrderModel.findOne({ id: roomId }, { _id: 0, id: 1, name: 1, userId: 1 }).lean()

  if (!order) {
    if (!isStaff && roomId !== uid) return { status: 404 }

    const userExists = await UserModel.exists({ id: roomId })
    if (!userExists) return { status: 404 }
  }

  const roomType: ChatRoomType = order ? "order" : "support"

  const now = Date.now()

  const discordParentChannelId = shared.webhookChannel.messaging_category

  const guild = bot.guilds.cache.get(shared.discord.guild)!

  let room = await RoomModel.findOne({ id: roomId }).lean()
  let channelId = room?.channelId || "none"
  let webhookId = room?.webhookId || "none"
  let dchannel: TextChannel | undefined
  let dwebhook: Webhook | undefined

  if (room) {
    dchannel = guild.channels.cache.get(room.channelId)! as TextChannel

    if (!dchannel) {
      dchannel = await guild.channels.create({
        name: `${roomType}-${roomId}`,
        type: ChannelType.GuildText,
        parent: discordParentChannelId
        // permissionOverwrites: [
        //   {
        //     id: shared.webhookChannel.role_staff,
        //     allow: ["ViewChannel", "ReadMessageHistory"],
        //     deny: ["SendMessages"]
        //   }
        // ]
      })
    }

    const webhooks = await dchannel.fetchWebhooks()
    const oldWebhook = webhooks.find((k) => k.id === room!.webhookId)

    if (oldWebhook) {
      dwebhook = oldWebhook
    } else {
      dwebhook = await dchannel.createWebhook({ name: `${order ? "Order" : "Support"} ${roomId}` })
    }

    await RoomModel.updateOne({ id: roomId }, { $set: { latestChatId: chatId, channelId: dchannel.id, webhookId: dwebhook.id, updatedAt: now } })
  } else {
    if (guild && bot.ws.status === 0) {
      const channelCreated = await guild.channels.create({
        name: `${roomType}-${roomId}`,
        type: ChannelType.GuildText,
        parent: discordParentChannelId
        // permissionOverwrites: [
        //   {
        //     id: shared.webhookChannel.role_staff,
        //     allow: ["ViewChannel", "ReadMessageHistory"],
        //     deny: ["SendMessages"]
        //   }
        // ]
      })

      dchannel = channelCreated

      const webhookCreated = await dchannel.createWebhook({ name: `${order ? "Order" : "Support"} ${roomId}` })

      dwebhook = webhookCreated

      webhookId = dwebhook.id
      channelId = dchannel.id
    }

    const createdRoom = await RoomModel.create({
      id: roomId,
      userId: order?.userId || roomId,
      channelId,
      webhookId,
      type: roomType,
      latestChatId: chatId,
      updatedAt: now
    })
    room = createdRoom.toObject()
  }

  const createdMessage = await MessageModel.create(chatData)

  if (dwebhook) {
    const webhookData: WebhookMessageCreateOptions = {
      username: `${isStaff ? "Staff" : "User"} ${uid}`,
      content: text || "-"
    }

    const fileUrl = chatData.fileUrl

    if (fileUrl) {
      webhookData.files = [fileUrl]
    }

    dwebhook.send(webhookData).catch(() => {})
  }

  const supportIds = sockets.getUserIds("staff")
  const recipients = new Set<string>([room.userId, ...supportIds])

  const socketPayload = {
    ...createdMessage.toObject(),
    tempId: s.tempId,
    roomId,
    roomUserId: room.userId,
    roomType: room.type,
    roomName: order?.name || `Support-${roomId}`,
    isSent: true
  }

  for (const targetId of recipients) {
    zender(uid, targetId, "chat_message", socketPayload)
  }

  return { status: 200 }
}

export async function getUserConvo(uid: string, cursor?: string): Promise<IResTemp> {
  const rooms = await paginateRooms(RoomModel, { userId: uid }, { cursor: cursor, limit: 20 })

  const orderIds = rooms.data.filter((k) => k.type === "order").map((k) => k.id)

  const messageIds = rooms.data.map((k) => k.latestChatId)

  const orders = await OrderModel.find({ id: { $in: orderIds } }, { _id: 0, id: 1, name: 1 }).lean()

  const messages = await MessageModel.find({ id: { $in: messageIds } }, { _id: 1, __v: 0 }).lean()

  const convos: IConvo[] = rooms.data.map((k) => {
    const message = messages.find((snap) => snap.roomId === k.id)!

    return {
      _id: k._id,
      id: k.id,
      userId: k.userId,
      roomType: k.type,
      roomName: orders.find((order) => order.id === k.id)?.name || `Support-${k.id}`,
      userName: `User ${k.userId}`,
      unreads: 0,
      lastMessage: message
    }
  })

  const convoStaff: PaginatedRoomsResult<IConvo> = {
    data: convos,
    meta: rooms.meta
  }

  return { status: 200, data: convoStaff }
}

export interface IMessageUser extends IMessage {
  userName: string
}

export async function getUserMessage(_uid: string, roomId: string, cursor?: string): Promise<IResTemp> {
  const chats = await paginateMessages(MessageModel, { roomId }, { cursor, limit: 16 })

  const userIds = chats.data.map((k) => k.userId)

  const users = await UserModel.find({ id: { $in: userIds } }, { _id: 1, id: 1, name: 1 }).lean()

  const messages: PaginatedMessagesResult<IMessageUser> = {
    meta: chats.meta,
    data: chats.data.map((k) => {
      const user = users.find((usr) => usr.id === k.userId)!

      return {
        ...k,
        userName: user.name
      }
    })
  }

  return { status: 200, data: messages }
}
