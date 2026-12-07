import cfg from "#cfg"
import { isProd } from "#lib/gen"
import { IExternalUser, UserProvider } from "#types/UserTypes"
import { IAny } from "#types/LibTypes"
import { AuthWA } from "../whatsapp/WhatsAppAuth"
import shared from "#lib/shared"

const HOST: string = isProd ? `https://${cfg.APP_HOST}` : `http://localhost:${cfg.APP_PORT}`

const CallBackURL: Record<string, IAny> = {
  google: {
    prod(state: string): string {
      return `https://accounts.google.com/o/oauth2/auth?redirect_uri=https%3A%2F%2F${cfg.APP_HOST}%2Fx%2Fauth%2Fgoogle%2Fredirect&client_id=${cfg.GOOGLE_CLIENT_ID}&access_type=offline&response_type=code&prompt=consent&scope=https%3A%2F%2Fwww.googleapis.com%2Fauth%2Fuserinfo.email%20https%3A%2F%2Fwww.googleapis.com%2Fauth%2Fuserinfo.profile&state=${state}`
    },
    dev(state: string): string {
      return `https://accounts.google.com/o/oauth2/auth?redirect_uri=http%3A%2F%2Flocalhost%3A9001%2Fx%2Fauth%2Fgoogle%2Fredirect&client_id=${cfg.GOOGLE_CLIENT_ID}&access_type=offline&response_type=code&prompt=consent&scope=https%3A%2F%2Fwww.googleapis.com%2Fauth%2Fuserinfo.email%20https%3A%2F%2Fwww.googleapis.com%2Fauth%2Fuserinfo.profile&state=${state}`
    }
  },
  luna: {
    prod(state: string): string {
      return `https://devanka.id/luna/authorize?client_id=${cfg.LUNA_CLIENT_ID}&redirect_uri=https%3A%2F%2F${cfg.APP_HOST}%2Fx%2Fauth%2Fluna%2Fredirect&state=${state}`
    },
    dev(state: string): string {
      return `https://devanka.id/luna/authorize?client_id=${cfg.LUNA_CLIENT_ID}&redirect_uri=http%3A%2F%2Flocalhost%3A9001%2Fx%2Fauth%2Fluna%2Fredirect&state=${state}`
    }
  },
  whatsapp: {
    prod(state: string): string {
      const clientId = AuthWA.setTrust(state)

      const waRaw = `${shared.waConfig.command} ${clientId}`
      const waText = encodeURIComponent(waRaw)
      return `https://wa.me/${shared.waConfig.phone_number}?text=${waText}`
    },
    dev(state: string): string {
      const clientId = AuthWA.setTrust(state)

      const waRaw = `${shared.waConfig.command} ${clientId}`
      const waText = encodeURIComponent(waRaw)
      return `https://wa.me/${shared.waConfig.phone_number}?text=${waText}`
    }
  }
}

const RedirectURL: { [key: string]: (v: string) => Promise<IAny> } = {
  async google(code: string): Promise<IAny> {
    const getAccess = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        client_id: cfg.GOOGLE_CLIENT_ID,
        client_secret: cfg.GOOGLE_CLIENT_SECRET,
        code: code,
        redirect_uri: `${HOST}/x/auth/google/redirect`,
        grant_type: "authorization_code"
      })
    })
      .then((res) => res.json())
      .then((res) => res)
      .catch((err) => {
        return { ok: false, errors: err, error: true }
      })
    if (!getAccess.access_token) return getAccess
    const userInfo = await fetch(`https://www.googleapis.com/oauth2/v2/userinfo?alt=json&access_token=${getAccess.access_token}`, {
      method: "GET",
      headers: { Authorization: `Bearer ${getAccess.id_token}` }
    })
      .then((res) => res.json())
      .then((res) => res)
      .catch((err) => {
        return { ok: false, errors: err, error: true }
      })
    if (!userInfo || userInfo.errors || userInfo.error) return userInfo

    if (userInfo.name) userInfo.nickname = userInfo.name

    return { ok: true, data: userInfo, provider: "google" }
  },
  async luna(code: string): Promise<IAny> {
    const getAccess = await fetch("https://devanka.id/luna/api/v1/token", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        client_id: cfg.LUNA_CLIENT_ID,
        client_secret: cfg.LUNA_CLIENT_SECRET,
        code: code,
        redirect_uri: `${HOST}/x/auth/luna/redirect`,
        grant_type: "authorization_code"
      })
    })
      .then((res) => res.json())
      .then((res) => res)
      .catch((err) => {
        return { ok: false, errors: err, error: true }
      })
    if (!getAccess.access_token) return getAccess
    const userInfo = await fetch("https://devanka.id/luna/api/v1/user", {
      method: "GET",
      headers: { Authorization: `Bearer ${getAccess.access_token}` }
    })
      .then((res) => res.json())
      .then((res) => res)
      .catch((err) => {
        return { ok: false, errors: err, error: true }
      })

    return { ok: true, data: userInfo, provider: "luna" }
  },
  async whatsapp(code: string): Promise<IAny> {
    const auth = AuthWA.find({ code })

    if (!auth) {
      return { ok: false, errors: "Auth Code is not found", error: true }
    }

    if (!auth.deleting && auth.cd >= 3) {
      AuthWA.update({ _id: auth._id }, { deleting: true })

      setTimeout(async () => {
        AuthWA.delete({ _id: auth._id })
      }, 1000 * 10)
    }

    if (auth.cd >= 3) {
      return { ok: false, error: true, errors: "You have reached the login request limit" }
    }

    if (auth.code !== code) {
      AuthWA.update({ _id: auth._id }, { cd: auth.cd + 1 })

      return { ok: false, error: true, errors: "The verification code you sent doesn't match any account in IngetYa" }
    }

    if (auth.expiry < Date.now()) {
      return { ok: false, error: true, errors: "The verification code you sent has expired.\nPlease try logging in again from the beginning." }
    }

    const ids = [auth.phoneNumber, auth.lid].filter((v): v is string => Boolean(v))

    const userInfo: IExternalUser = {
      id: auth.phoneNumber || auth.lid || "",
      lid: auth.lid,
      ids,
      name: auth.name,
      ok: true,
      phoneNumber: auth.phoneNumber
    }

    AuthWA.delete({ code })

    return { ok: true, data: userInfo, provider: "whatsapp", trustedState: auth.state }
  }
}

export function isProviderValid(provider: string, useWA?: boolean): boolean {
  const valid_provider: UserProvider[] = ["google", "luna"]
  if (useWA) valid_provider.unshift("whatsapp")
  if (valid_provider.find((k) => k === provider)) return true
  return false
}

export function getOAuthUrl(provider: UserProvider, state: string) {
  const redirectUrl = CallBackURL[provider][isProd ? "prod" : "dev"](state)
  return redirectUrl
}

export async function getOAuthUser({ code, provider }: { code: string; provider: string }): Promise<IAny> {
  const userData = await RedirectURL[provider](code)
  return userData
}
