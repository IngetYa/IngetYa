import { Colors } from "discord.js"
import cfg from "#cfg"
import { genhex, isProd, parseBase64, rNumber, toBase64 } from "#lib/gen"
import { webhook } from "#main/webhook/webhook"
import UserModel from "#models/UserModel"
import { IAny, IResTemp } from "#types/LibTypes"
import { IExternalUser, IUser, IUserTemp } from "#types/UserTypes"
import { validateTurnstile } from "#main/siteVerify"
import { Auth } from "#main/Auth"
import logger from "#lib/logger"
import { emailCode } from "#lib/otpSender"

const HOST: string = isProd ? `https://${cfg.APP_HOST}` : `http://localhost:${cfg.APP_PORT}`

const PROV_HOST = "https://devanka.id/luna"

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

  const q = parseBase64(query.i)

  // if (uid && q?.link?.toString()) return authLinkedLogin(uid, email, s.lang);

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

  // const stateData = {
  //   client_id: cfg.LUNA_CLIENT_ID,
  //   redirect_uri: `${HOST}/x/auth/redirect`,
  //   initialEmail: s.email,
  //   lang: typeof q.lang === "string" && q.lang === "id" ? "id" : "en",
  //   state: toBase64(q)
  // }

  // const queryString = new URLSearchParams(stateData).toString()

  // const url = `${PROV_HOST}/authorize?${queryString}`

  // return { status: 200, code: "ok", data: { url } }
}

export async function processThirdParty(usr: IExternalUser): Promise<IResTemp> {
  const existingAccount = await UserModel.findOne({ luna: usr.id }).lean()

  if (existingAccount) {
    return { status: 200, data: { user: existingAccount } }
  }

  const userSize = await UserModel.countDocuments()

  const userId = "7" + rNumber(5).toString() + userSize

  const newUser: IUser = {
    id: userId,
    email: usr.email ? usr.email : `usr${usr.id}@luna.devanka.id`,
    name: usr.name,
    hex: genhex(2).toUpperCase(),
    createdAt: Date.now(),
    updatedAt: Date.now()
  }
  await UserModel.create(newUser)

  webhook("service_accounts", {
    title: "Registered",
    description: `**ID** ${userId}\n**Luna** ${usr.id}`,
    color: Colors.Green,
    ts: true
  })

  return { status: 200, data: { user: newUser } }
}

export async function authLinkedLogin(uid: string, email: string, lang: IAny): Promise<IResTemp> {
  const isUsed = await UserModel.exists({
    data: {
      $elemMatch: {
        email: email,
        provider: "luna"
      }
    }
  })

  if (isUsed) {
    return { status: 400, code: "auth_email_existed" }
  }

  const user = await UserModel.findOne({ id: uid })
  if (!user) return { status: 404, code: "auth_user_notfound3" }

  const isLinked = user.data?.find((d) => d.provider === "luna")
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

  logger.success(`${gencode} ${email}`)

  if (isProd) {
    emailCode(email, gencode.toString(), lang)
  }

  webhook("luna-emails", {
    author: { name: `User ${uid}` },
    description: "Trying to LINK",
    color: Colors.Blurple,
    fields: [{ name: "Email", value: email }],
    timestamp: new Date().toISOString()
  })

  return { status: 200, code: "OK", data: { email: email, step: 2 } }
}
