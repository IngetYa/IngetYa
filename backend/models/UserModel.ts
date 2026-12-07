import { model, Model, Schema } from "mongoose"
import { IUser } from "#types/UserTypes"

export type IUserModel = Model<IUser>

const schema = new Schema(
  {
    id: { type: String, required: true },
    name: { type: String },
    email: { type: String },
    phoneNumber: { type: String },
    lid: { type: String },
    data: {
      type: [
        {
          externalId: { type: String },
          email: { type: String },
          phoneNumber: { type: String },
          lid: { type: String },
          name: { type: String },
          provider: { type: String, enum: ["ingetya", "whatsapp", "google", "luna"], required: true },
          linkedAt: { type: Number, required: true },
          _id: false
        }
      ],
      required: true,
      _id: false
    },
    createdAt: { type: Number, required: true },
    updatedAt: { type: Number, required: true },
    hex: { type: String, required: true },
    access: { type: [String], enum: ["staff", "support", "products", "orders", "bills", "accounts", "balance", "reseller", "owner"] }
  },
  {
    versionKey: false
  }
)

const UserModel: IUserModel = model<IUser>("User", schema)

export default UserModel
