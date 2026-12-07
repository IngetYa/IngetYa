import { Colors } from "discord.js"
import { genhex, isProd, parseBase64, rNumber } from "#lib/gen"
import { webhook } from "#main/webhook/webhook"
import UserModel from "#models/UserModel"
import { IAny, IResTemp } from "#types/LibTypes"
import { IExternalUser, IUser, IUserData, IUserSession, IUserTemp, UserProvider } from "#types/UserTypes"
import { validateTurnstile } from "#main/siteVerify"
import { Auth } from "#main/Auth"
import logger from "#lib/logger"
import { emailCode } from "#lib/otpSender"
import { APIEmbed } from "#types/DiscordTypes"

export async function getMe(uid: string): Promise<IResTemp> {
  const user = await UserModel.findOne({ id: uid }).lean()
  if (!user) return { status: 401, code: "unauthorized", error: "Unauthorized" }

  const userData: IUserTemp = {
    id: user.id,
    data: user.data,
    name: user.name,
    email: user.email,
    access: user.access
  }

  return { status: 200, code: "ok", data: userData }
}

export async function authHex(s: IAny): Promise<IResTemp> {
  if (typeof s?.hex !== "string") return { status: 400, code: "auth_hex_notfound" }

  const hex = s.hex.toString().toUpperCase().trim() as string

  const user = await UserModel.findOne({ hex }).lean()
  if (!user) return { status: 400, code: "auth_hex_notfound" }

  return { status: 200, data: { user } }
}

export async function authLogin(uid?: string, s?: IAny, query?: IAny): Promise<IResTemp> {
  if (!s) return { status: 400 }

  if (isProd) {
    const token = s.token
    if (typeof token !== "string") return { status: 403, code: "turnstile_failed" }

    const humanVerified = await validateTurnstile(token)
    if (!humanVerified) return { status: 403, code: "turnstile_failed" }
  }

  if (typeof s?.email !== "string") return { status: 400, code: "auth_err_01" }

  const email = s.email.toString().toLowerCase() as string

  const mailValid = /^[\w-.]+@([\w-]+\.)+[\w-]{2,4}$/g
  if (!email.match(mailValid)) return { status: 400, code: "auth_err_02" }

  const q = query?.i ? parseBase64(query.i) : null

  if (uid && q?.link?.toString()) return authLinkedLogin(uid, email, s.lang)

  let gencode: number = rNumber(6)
  const expiry = Date.now() + 1000 * 60 * 10

  const existingAuth = Auth.find({ email })

  if (existingAuth) {
    if (!existingAuth.deleting && existingAuth.rate >= 3) {
      Auth.update({ _id: existingAuth._id }, { deleting: true })

      setTimeout(async () => {
        Auth.delete({ _id: existingAuth._id })
      }, 1000 * 10)
    }

    if (existingAuth.rate >= 3) {
      return { status: 429, code: "auth_login_rate_limit" }
    }

    Auth.update(
      { _id: existingAuth._id },
      {
        rate: existingAuth.rate + 1,
        otp: { code: existingAuth.otp.code, expiry }
      }
    )

    gencode = Number(existingAuth.otp.code)
  } else {
    Auth.create({
      email,
      otp: {
        code: gencode,
        expiry: expiry
      },
      rate: 0,
      cd: 0
    })
  }

  logger.success(`${gencode} ${email}`)

  if (isProd) {
    emailCode(email, gencode.toString(), q?.lang?.toString())
  }

  webhook("service_accounts", {
    description: "Trying to LOGIN",
    color: Colors.Blurple,
    fields: [{ name: "Email", value: email }],
    timestamp: new Date().toISOString()
  })

  return { status: 200, code: "OK", data: { email, step: 2 } }
}

export async function authVerify(uid: string | undefined, s: IAny, query?: IAny): Promise<IResTemp> {
  if (!s) return { status: 403, code: "turnstile_failed" }

  if (isProd) {
    if (typeof s.token !== "string") return { status: 403, code: "turnstile_failed" }

    const humanVerified = await validateTurnstile(s.token)
    if (!humanVerified) return { status: 403, code: "turnstile_failed" }
  }

  const email = s.email.toString().trim() as string

  const mailValid = /^[\w-.]+@([\w-]+\.)+[\w-]{2,4}$/g
  if (!email.toLowerCase().match(mailValid)) return { status: 400, code: "email_not_valid" }

  if (typeof s.code !== "number" && typeof s.code !== "string") return { status: 404, code: "auth_otp_notfound" }

  const code = Number(s.code)

  const existingAuth = Auth.find({ email })

  if (!existingAuth) {
    return { status: 404, code: "auth_otp_notfound" }
  }

  webhook("service_accounts", {
    description: "Trying to VERIFY",
    color: Colors.Blurple,
    fields: [
      { name: "Email", value: email },
      { name: "Attemp", value: `${existingAuth.cd + 1}` }
    ],
    timestamp: new Date().toISOString()
  })

  if (!existingAuth.deleting && existingAuth.cd >= 4) {
    Auth.update({ _id: existingAuth._id }, { deleting: true })

    setTimeout(async () => {
      Auth.delete({ _id: existingAuth._id })
    }, 1000 * 10)
  }

  if (existingAuth.cd >= 4) {
    return { status: 429, code: "auth_try_rate_limit" }
  }

  if (existingAuth.otp.code !== code) {
    Auth.update({ _id: existingAuth._id }, { cd: existingAuth.cd + 1 })

    return { status: 404, code: "auth_otp_notfound" }
  }

  if (existingAuth.otp.expiry < Date.now()) {
    return { status: 404, code: "auth_otp_expired", data: { restart: 1 } }
  }

  const q = query?.i ? parseBase64(query.i) : null

  if (uid && q?.link?.toString()) return processLinkedUser(uid, email)

  return await processUser(email)
}

export async function processUser(email: string): Promise<IResTemp> {
  const provider: UserProvider = "ingetya"

  const existingUser = await UserModel.findOne({
    data: {
      $elemMatch: {
        email: email,
        provider: provider
      }
    }
  })

  const userSession: Partial<IUserSession> = {}

  if (existingUser) {
    Auth.delete({ email })

    userSession.id = existingUser.id
    userSession.createdAt = existingUser.createdAt

    await existingUser.save()

    return { status: 200, data: { user: userSession, step: 3 } }
  }

  const userSize = await UserModel.countDocuments()

  const userId = "7" + rNumber(2).toString() + userSize.toString()

  const userCreated = Date.now()

  const iregex = /[^A-Za-z0-9]/g

  const names = email.split("@")
  const displayName = names[0].replace(iregex, "")

  const newUser: IUser = {
    id: userId,
    name: displayName,
    email,
    data: [{ externalId: userId, email, provider, linkedAt: userCreated }],
    hex: genhex(2).toUpperCase(),
    createdAt: userCreated,
    updatedAt: userCreated
  }

  await UserModel.create(newUser)

  Auth.delete({ email })

  webhook("service_names", {
    author: { name: `User ${newUser.id}` },
    description: "**Claimed**\n" + newUser.name,
    color: Colors.Green,
    timestamp: new Date().toISOString()
  })

  webhook("service_accounts", {
    title: `Registered: ID ${userId}`,
    color: Colors.Green,
    fields: [
      { name: "Email", value: email },
      { name: "Provider", value: provider },
      { name: "ID", value: userId }
    ],
    timestamp: new Date().toISOString()
  })

  userSession.id = userId
  userSession.createdAt = userCreated

  return { status: 200, data: { user: userSession, step: 3 } }
}

export async function processLinkedUser(uid: string, email: string): Promise<IResTemp> {
  const provider: UserProvider = "ingetya"

  const user = await UserModel.findOne({ id: uid })
  if (!user) return { status: 400, code: "auth_user_notfound2" }

  const isLinked = user.data.find((d) => d.provider === "ingetya")

  if (isLinked) return { status: 400, code: "auth_had_linked_email" }

  const newProviderData: IUserData = {
    email: email,
    externalId: uid,
    name: `User ${uid}`,
    provider,
    linkedAt: Date.now()
  }

  user.data.push(newProviderData)
  user.email = email
  await user.save()

  Auth.delete({ email })

  webhook("service_accounts", {
    title: `Linked: ID ${uid}`,
    color: Colors.Green,
    fields: [
      { name: "Email", value: email },
      { name: "Provider", value: provider },
      { name: "ID", value: uid }
    ],
    timestamp: new Date().toISOString()
  })

  return { status: 200, data: { step: 3 } }
}

export async function processThirdParty(usr: IExternalUser, provider: UserProvider): Promise<IResTemp> {
  const ids = Array.from(new Set([usr.id, ...(usr.ids || [])].filter(Boolean)))

  const matchOr: Record<string, unknown>[] = [{ externalId: { $in: ids } }]
  if (usr.phoneNumber) matchOr.push({ phoneNumber: usr.phoneNumber })
  if (usr.lid) matchOr.push({ lid: usr.lid })

  const existingUser = await UserModel.findOne({
    data: {
      $elemMatch: {
        provider: provider,
        $or: matchOr
      }
    }
  })

  const userSession: Partial<IUserSession> = {}

  if (existingUser) {
    const providerIndex = existingUser.data.findIndex((d) => d.provider === provider && (ids.includes(d.externalId) || (usr.phoneNumber && d.phoneNumber === usr.phoneNumber) || (usr.lid && d.lid === usr.lid)))

    if (providerIndex !== -1) {
      existingUser.data[providerIndex].name = usr.name
      if (usr.email) existingUser.data[providerIndex].email = usr.email
      if (usr.phoneNumber) {
        existingUser.data[providerIndex].phoneNumber = usr.phoneNumber
        existingUser.phoneNumber = usr.phoneNumber
      }
      if (usr.lid) {
        existingUser.data[providerIndex].lid = usr.lid
        existingUser.lid = usr.lid
      }
    }

    await existingUser.save()

    userSession.id = existingUser.id
    userSession.createdAt = existingUser.createdAt

    return { status: 200, data: { user: userSession } }
  }

  const userSize = await UserModel.countDocuments()

  const userId = "7" + rNumber(2).toString() + userSize

  const userCreated = Date.now()

  const userString = usr.email || usr.phoneNumber || usr.lid || "unknown"
  const userLabel = usr.email ? "Email" : "Phone Number"

  const newUser: IUser = {
    id: userId,
    email: usr.email,
    phoneNumber: usr.phoneNumber,
    lid: usr.lid,
    name: usr.name,
    hex: genhex(2).toUpperCase(),
    data: [
      {
        externalId: usr.id,
        email: usr.email,
        phoneNumber: usr.phoneNumber,
        lid: usr.lid,
        name: usr.name,
        provider: provider,
        linkedAt: userCreated
      }
    ],
    createdAt: userCreated,
    updatedAt: userCreated
  }

  await UserModel.create(newUser)

  const webhookData: APIEmbed = {
    title: `Registered: ID ${userId}`,
    color: Colors.Green,
    fields: [
      { name: userLabel, value: userString },
      { name: "Provider", value: provider },
      { name: "ID", value: usr.id }
    ],
    timestamp: new Date().toISOString()
  }

  if (usr.name) webhookData.fields!.push({ name: "Name", value: usr.name })

  webhook("service_names", {
    author: { name: `User ${newUser.id}` },
    description: "**Claimed**\n" + newUser.name,
    color: Colors.Green,
    timestamp: new Date().toISOString()
  })

  webhook("service_accounts", webhookData)

  userSession.id = userId
  userSession.createdAt = userCreated

  return { status: 200, data: { user: userSession } }
}

export async function authLinkedLogin(uid: string, email: string, lang: IAny): Promise<IResTemp> {
  const isUsed = await UserModel.exists({
    data: {
      $elemMatch: {
        email: email,
        provider: "ingetya"
      }
    }
  })

  if (isUsed) {
    return { status: 400, code: "auth_email_existed" }
  }

  const user = await UserModel.findOne({ id: uid })
  if (!user) return { status: 404, code: "auth_user_notfound3" }

  const isLinked = user.data.find((d) => d.provider === "ingetya")
  if (isLinked) return { status: 400, code: "auth_had_linked_email" }

  const existingAuth = Auth.find({ email })

  let gencode: number = rNumber(6)
  const expiry = Date.now() + 1000 * 60 * 10

  if (existingAuth) {
    if (!existingAuth.deleting && existingAuth.rate >= 3) {
      Auth.update({ _id: existingAuth._id }, { deleting: true })

      setTimeout(async () => {
        Auth.delete({ _id: existingAuth._id })
      }, 1000 * 10)
    }

    if (existingAuth.rate >= 3) {
      return { status: 429, code: "auth_link_rate_limit" }
    }

    Auth.update(
      { _id: existingAuth._id },
      {
        rate: existingAuth.rate + 1,
        otp: { code: existingAuth.otp.code, expiry }
      }
    )

    gencode = Number(existingAuth.otp.code)
  } else {
    Auth.create({
      email,
      otp: {
        code: gencode,
        expiry: expiry
      },
      link: true,
      rate: 0,
      cd: 0
    })
  }

  logger.success(`${gencode} ${email} (link)`)

  if (isProd) {
    emailCode(email, gencode.toString(), lang)
  }

  webhook("service_accounts", {
    author: { name: `User ${uid}` },
    description: "Trying to LINK",
    color: Colors.Blurple,
    fields: [{ name: "Email", value: email }],
    timestamp: new Date().toISOString()
  })

  return { status: 200, code: "OK", data: { email: email, step: 2 } }
}

export async function processLinkedThirdParty(usr: IExternalUser, provider: UserProvider, uid: string): Promise<IResTemp> {
  const user = await UserModel.findOne({ id: uid })

  if (!user) return { status: 400, code: "auth_user_notfound1" }

  const isLinked = user.data.find((d) => d.provider === provider)
  if (isLinked) return { status: 400, code: "auth_had_linked_provider" }

  const ids = Array.from(new Set([usr.id, ...(usr.ids || [])].filter(Boolean)))
  const matchOr: Record<string, unknown>[] = [{ externalId: { $in: ids } }]
  if (usr.phoneNumber) matchOr.push({ phoneNumber: usr.phoneNumber })
  if (usr.lid) matchOr.push({ lid: usr.lid })

  const isUsed = await UserModel.exists({
    data: {
      $elemMatch: {
        provider: provider,
        $or: matchOr
      }
    }
  })

  if (isUsed) return { status: 400, code: "auth_provider_existed" }

  const userCreated = Date.now()

  const userString = usr.email || usr.phoneNumber || usr.lid || "unknown"
  const userLabel = usr.email ? "Email" : "Phone Number"

  const newProviderData: IUserData = {
    externalId: usr.id,
    email: usr.email,
    phoneNumber: usr.phoneNumber,
    lid: usr.lid,
    name: usr.name,
    provider,
    linkedAt: userCreated
  }

  user.data.push(newProviderData)

  if (usr.phoneNumber) user.phoneNumber = usr.phoneNumber
  if (usr.lid) user.lid = usr.lid

  await user.save()

  const webhookData: APIEmbed = {
    title: `Linked: ID ${uid}`,
    color: Colors.Green,
    fields: [
      { name: userLabel, value: userString },
      { name: "Provider", value: provider },
      { name: "ID", value: usr.id }
    ],
    timestamp: new Date().toISOString()
  }

  if (usr.name) webhookData.fields!.push({ name: "Name", value: usr.name })

  webhook("service_accounts", webhookData)

  return { status: 200 }
}

export async function unlinkAccount(uid: string, provider: UserProvider): Promise<IResTemp> {
  const user = await UserModel.findOne({ id: uid })

  if (!user) return { status: 404, code: "auth_user_notfound4" }

  if (user.data.length <= 1) {
    return { status: 400, code: "auth_last_linked" }
  }

  const providerIndex = user.data.findIndex((d) => d.provider === provider)

  if (providerIndex === -1) {
    return { status: 404, code: "auth_provider_notfound" }
  }

  const unlinkedData = {
    id: user.data[providerIndex].externalId,
    provider: user.data[providerIndex].provider
  }

  user.data.splice(providerIndex, 1)
  await user.save()

  webhook("service_accounts", {
    title: `Unlinked: ID ${uid}`,
    color: Colors.Red,
    fields: [
      { name: "Provider", value: provider },
      { name: "ID", value: unlinkedData.id }
    ],
    timestamp: new Date().toISOString()
  })

  return { status: 200, code: "auth_unlink_success" }
}
