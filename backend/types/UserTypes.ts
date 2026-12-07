export type UserProvider = "ingetya" | "whatsapp" | "google" | "luna"

export interface IExternalUser {
  ok: true
  id: string
  ids?: string[]
  name: string
  email?: string
  phoneNumber?: string
  lid?: string
}

export interface IUserSession {
  id: string
  createdAt: number
}

export interface IUserAuth {
  id: string
  email?: string
  nickname?: string
}

export interface IUserData {
  externalId: string
  email?: string
  phoneNumber?: string
  lid?: string
  name?: string
  provider: UserProvider
  linkedAt: number
}

export type UserAccess = "staff" | "support" | "products" | "orders" | "bills" | "accounts" | "balance" | "reseller" | "owner"

export interface IUser {
  id: string
  email?: string
  phoneNumber?: string
  lid?: string
  name: string
  nextName?: number
  data: IUserData[]
  access?: UserAccess[]
  hex: string
  createdAt: number
  updatedAt: number
}

export type IUserTemp = Partial<IUser>
