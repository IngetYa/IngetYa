import express, { NextFunction, Request, Response, Router } from "express"
import { genhex, parseBase64, rep, toBase64 } from "#lib/gen"
import { authHex, authLogin, authVerify, getMe, processThirdParty } from "#controllers/AuthController"
import { IUser, IUserSession, UserProvider } from "#types/UserTypes"
import { isUser } from "#core/middlewares"
import { cooldown } from "#core/cooldown"
import { getOAuthUrl, getOAuthUser, isProviderValid } from "#controllers/OAuthController"
import { IAny } from "#types/LibTypes"

const router: Router = express.Router()

router.use(express.json({ limit: "100KB" }))

router.get("/get-user", cooldown.user("user", 1000), isUser, async (req: Request, res: Response) => {
  const me = rep(await getMe(req.user!.id))

  return res.status(me.status).json(me)
})

router.post("/sign-in", async (req: Request, res: Response) => {
  const signIn = rep(await authLogin(req.user?.id, req.body, req.query))

  return res.status(signIn.status).json(signIn)
})

router.post("/verify", async (req: Request, res: Response) => {
  const q = req.query.i?.toString()

  const userVerified = rep(await authVerify(req.user?.id, req.body, req.query))

  if (!userVerified.ok) {
    return res.status(userVerified.status).json(userVerified)
  }

  if ((q?.link?.toString() || "none") === "1") {
    return res.status(userVerified.status).json(userVerified)
  }

  const userData = userVerified.data.user as IUserSession

  if (userVerified.status === 200 && userData) {
    req.user = {
      id: userData.id,
      createdAt: userData.createdAt
    }
  }

  return res.status(userVerified.status).json(userVerified)
})

router.post("/user-hex", async (req: Request, res: Response) => {
  const signHex = rep(await authHex(req.body))

  if (signHex.ok) {
    const userData = signHex.data.user as IUser

    req.user = {
      id: userData.id,
      createdAt: userData.createdAt
    }
  }

  return res.status(signHex.status).json(signHex)
})

const temp: Record<IAny, IAny> = {}

router.get("/:provider/redirect", async (req: Request, res: Response, next: NextFunction) => {
  const { provider: prov } = req.params

  if (!prov) return next()

  const provider = prov.toString() as UserProvider

  if (!isProviderValid(provider, true)) return next()

  const { code, state } = req.query

  const userState = (state ? parseBase64(state) : {}) as Record<string, string>

  if (!code) {
    userState.error = "auth_failed"

    const queryString = new URLSearchParams(userState).toString()

    return res.redirect(`/portal?${queryString}`)
  }

  const userCode = code.toString()

  const user = await getOAuthUser({ code: userCode, provider })

  if (!user || !user.ok || user.error || user.errors) {
    userState.error = "auth_failed"

    const queryString = new URLSearchParams(userState).toString()

    return res.redirect(`/portal?${queryString}`)
  }

  const verifyUser = rep(await processThirdParty(user.data, provider))

  if (!verifyUser.ok || verifyUser.status !== 200) {
    userState.error = "auth_failed"

    const queryString = new URLSearchParams(userState).toString()

    return res.redirect(`/portal?${queryString}`)
  }

  const userData = verifyUser.data.user as IUser

  req.user = {
    id: userData.id,
    createdAt: userData.createdAt
  }

  const queryString = new URLSearchParams(userState).toString()

  const redirectURL = "/portal" + (queryString.length >= 1 ? `?${queryString}` : "")

  return res.redirect(redirectURL)
})

router.get("/:provider", (req: Request, res: Response, next: NextFunction) => {
  const { provider } = req.params

  if (!isProviderValid(provider.toString())) return next()

  const states = JSON.parse(JSON.stringify(req.query || {}))

  delete states.overwrite

  if (Object.keys(states).length < 1) return next()

  if (req.user) {
    if (req.query.overwrite?.toString() === "1") {
      const queryString = new URLSearchParams(states)

      return res.redirect(`/luna/authorize?${queryString}`)
    }

    if (states.errorParse) states.errorMsg = "Gagal parsing data user"

    const userCloudOTP = genhex(16)
    states.user = `${req.user.id}.${userCloudOTP}`
    temp[req.user.id] = userCloudOTP
  }

  const oauthUrl = getOAuthUrl(provider as UserProvider, toBase64(states))

  return res.redirect(oauthUrl)
})

router.get("/logout", (req: Request, res: Response) => {
  const redirect = req.query.redirect?.toString() || "/"

  const isJsonRequest = req.headers.accept?.includes("application/json") || req.headers["x-requested-with"] === "XMLHttpRequest"

  req.session.destroy(() => {
    if (isJsonRequest) return res.status(200).json({ ok: true, status: 200 })

    return res.redirect(redirect)
  })
})

export default router
