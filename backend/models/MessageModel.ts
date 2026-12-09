import { model, Model, Schema } from "mongoose"
import type { IMessage } from "#types/ServiceTypes"

export type IMessageModel = Model<IMessage>

const schema = new Schema(
  {
    id: { type: String, required: true },
    userId: { type: String, required: true },
    roomId: { type: String, required: true },
    fileUrl: { type: String },
    fileKey: { type: String },
    fileName: { type: String },
    text: { type: String },
    readers: { type: [String], default: [] },
    createdAt: { type: Number, default: Date.now() },
    expiresAt: { type: Number }
  },
  {
    versionKey: false
  }
)

const MessageModel: IMessageModel = model<IMessage>("Message", schema)

export default MessageModel
