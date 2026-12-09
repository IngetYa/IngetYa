import { model, Model, Schema } from "mongoose"
import type { IOrder } from "#types/ServiceTypes"

export type IOrderModel = Model<IOrder>

const schema = new Schema(
  {
    id: { type: String, required: true },
    userId: { type: String, required: true },
    productId: { type: String, required: true },
    paymentId: { type: String, required: true },
    contentId: { type: String },
    slug: { type: String },
    name: { type: String, required: true },
    package: { type: String, enum: ["month-1", "month-2"], required: true },
    guests: { type: String, enum: ["guest-1", "guest-2", "guest-3", "guest-4"], required: true },
    addOns: { type: [String], enum: ["book-1"] },
    status: { type: String, enum: ["unpaid", "draft", "published", "paused", "expired", "bundling"], required: true },
    driveUrl: { type: String },
    eventDate: { type: Number },
    createdAt: { type: Number, required: true, default: Date.now() },
    expiresAt: { type: Number, required: true }
  },
  {
    versionKey: false
  }
)

const OrderModel: IOrderModel = model<IOrder>("Order", schema)

export default OrderModel
