export type UserAccess = "staff" | "support" | "products" | "orders" | "bills" | "accounts" | "balance" | "reseller" | "owner"

export type UserProvider = "ingetya" | "whatsapp" | "google" | "luna"

export interface IUserData {
  externalId: string
  email?: string
  phoneNumber?: string
  lid?: string
  name?: string
  provider: UserProvider
  linkedAt: number
}

export interface IUser {
  id: string
  email?: string
  name: string
  data?: IUserData[]
  createdAt: number
  access?: UserAccess[]
}
