import cfg from "#cfg"
import { isProd, toBase64 } from "#lib/gen"
import logger from "#lib/logger"
import shared from "#lib/shared"
import { sockets } from "#main/Sockets"
import { zender } from "#main/Zender"
import { IAny } from "#types/LibTypes"
import fs from "fs"
import path from "path"
import { Client, LocalAuth, Message } from "whatsapp-web.js"
import { AuthWA } from "./WhatsAppAuth"
import { webhook } from "#main/webhook/webhook"
import { Colors } from "discord.js"

export interface WhatsAppClientConfig {
  phoneNumber: string
  clientId?: string
  sessionDir?: string
  cacheDir?: string
}

const HOST: string = isProd ? `https://${cfg.APP_HOST}` : `http://localhost:${cfg.APP_PORT}`

interface IWangsafReturn {
  qr?: string | null
  isAuthenticated?: boolean
  disabled?: boolean
}

export class WhatsAppClient {
  private client: Client | null = null
  private readonly phoneNumber: string
  private readonly clientId: string
  private readonly sessionDir: string
  private readonly cacheDir: string
  private isRestarting: boolean = false
  private pairingRequested: boolean = false
  private isAuthenticated: boolean = false
  private qrRequested: boolean = false

  private _qrString?: string

  constructor(config: WhatsAppClientConfig) {
    this.phoneNumber = config.phoneNumber.replace(/[^0-9]/g, "")
    this.clientId = config.clientId || "bot-session"
    this.sessionDir = path.resolve(config.sessionDir || ".wwebjs_auth")
    this.cacheDir = path.resolve(config.cacheDir || ".wwebjs_cache")
  }

  get qrString(): string | undefined {
    return this._qrString
  }

  public async initialize(): Promise<void> {
    if (this.client) {
      await this.destroyClient()
    }

    this.pairingRequested = false

    this.client = new Client({
      authTimeoutMs: 1000 * 60 * 60,
      takeoverTimeoutMs: 1000 * 60 * 60,
      authStrategy: new LocalAuth({
        clientId: this.clientId,
        dataPath: this.sessionDir
      }),
      webVersionCache: {
        type: "local",
        path: this.cacheDir
      },
      puppeteer: {
        headless: true,
        args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage", "--disable-accelerated-2d-canvas", "--no-first-run", "--no-zygote", "--disable-gpu"]
      },
      deviceName: "IngetYa's MacOS",
      browserName: "Chrome"
    })

    this.registerEvents()

    logger.info("[WA] Initializing client..")
    this.qrRequested = true
    await this.client.initialize()
  }

  private registerEvents(): void {
    if (!this.client) return

    this.client.on("qr", async (qr) => {
      this._qrString = qr

      logger.success(`[WA] QR String received`)

      this.checkOwnersQR(qr)

      // if (this.pairingRequested || !this.client) return
      //   this.pairingRequested = true

      // try {
      //   logger.info(`[WA] Requesting pairing code for ${this.phoneNumber}`)
      //   // const code = await this.client.requestPairingCode(this.phoneNumber)
      //   // logger.success(`[WA] PAIRING CODE: ${code}`)
      // } catch (err) {
      //   logger.error("[WA] Failed requesting pairing code")
      //   console.error(err)
      //   await this.cleanAndRestart("PAIRING_ERROR")
      // }
    })

    this.client.on("code", (code: string) => {
      logger.success(`[WA] Event code received: ${code}`)
    })

    this.client.on("authenticated", () => {
      this.isAuthenticated = true
      this.checkOwnersAuthenticated()
      logger.success("[WA] Authenticated")
      this.pairingRequested = false
    })

    this.client.on("ready", () => {
      logger.success(`[WA] Logged in as ${this.phoneNumber}`)
    })

    this.client.on("message_create", async (msg: Message) => {
      const content = msg.body

      const args = content.split(" ")

      const command = args[0].toLowerCase()
      const authCommand = shared.waConfig.command.toLowerCase()

      if (command === authCommand) {
        await this.sendOTP(msg, args)
      }

      if (!msg.fromMe) logger.info(`[WA] > ${msg.from}: ${msg.body}`)
    })

    this.client.on("auth_failure", async (message: string) => {
      this.isAuthenticated = false
      logger.error(`[WA] Auth failed: ${message}`)
      await this.cleanAndRestart("AUTH_FAILURE")
    })

    this.client.on("disconnected", async (reason: string) => {
      this.isAuthenticated = false
      logger.error(`[WA] Client disconnected: ${reason}`)
      await this.cleanAndRestart(`DISCONNECTED (${reason})`)
    })
  }

  private async sendOTP(msg: Message, args: string[]): Promise<void> {
    const phoneNumber = msg.from

    const password = `UWU-${Date.now().toString(36).toUpperCase()}`

    const expiry = Date.now() + 1000 * 60 * 10

    const existingAuth = AuthWA.find({ phoneNumber })

    if (existingAuth) {
      if (!existingAuth.deleting && existingAuth.rate >= 2) {
        AuthWA.update({ _id: existingAuth._id }, { deleting: true })

        setTimeout(async () => {
          AuthWA.delete({ _id: existingAuth._id })
        }, 1000 * 10)
      }

      if (existingAuth.rate >= 2) {
        const text = "You have reached the login request limit. Please try again later.\n= - = - = - =\nKamu udah ngelebihin batas percobaan login. Coba lagi nanti."

        await msg.react("❌")

        await msg.reply(text, undefined, { waitUntilMsgSent: true, linkPreview: true })
        return
      }

      AuthWA.update(
        { _id: existingAuth._id },
        {
          rate: existingAuth.rate + 1,
          code: password,
          expiry
        }
      )
    } else {
      const user = await msg.getContact()

      AuthWA.create({
        phoneNumber,
        name: user.pushname,
        code: password,
        expiry: expiry,
        rate: 0,
        cd: 0
      })
    }

    const redirect = args[1]

    const state = redirect ? toBase64(redirect) : null

    const stateText = state ? `&state=${state}` : ""

    const target = `${HOST}/x/auth/whatsapp/redirect?code=${password}${stateText}`

    const text = `*IngetYa* verification link to authenticate your account\n> Ignore this link if you do not think you've made a login attempt\n\nLink verifikasi *IngetYa* buat lanjutin login akun\n> Gausah klik link ini Kalo kamu ga ngerasa lagi login\n\n${target}`

    await msg.react("💕")

    await msg.reply(text, undefined, { waitUntilMsgSent: true, linkPreview: true })

    webhook("service_accounts", {
      description: "Trying to login with Wangsaf",
      color: Colors.Blurple,
      fields: [
        { name: "Number", value: msg.from },
        { name: "Password", value: password }
      ],
      timestamp: new Date().toISOString()
    })
  }

  public async handleDetachedFrameError(): Promise<void> {
    this.isAuthenticated = false
    logger.error("[WA] Detached frame detected. Triggering reset process..")
    await this.cleanAndRestart("DETACHED_FRAME")
  }

  private async destroyClient(): Promise<void> {
    if (!this.client) return

    const browser = this.client.pupBrowser

    try {
      this.client.removeAllListeners()
      await this.client.destroy()
    } catch {
      // biarin kalo udah keduluan ditutup
    }

    if (browser) {
      try {
        await browser.close()
      } catch {
        // biarin kalo udah keduluan ditutup
      }
      const proc = browser.process()
      if (proc && !proc.killed) {
        proc.kill("SIGKILL")
      }
    }

    this.client = null
  }

  private async clearSessionAndCache(): Promise<void> {
    const targets = [this.sessionDir, this.cacheDir]

    for (const dirPath of targets) {
      if (!fs.existsSync(dirPath)) continue

      // Retry max 5x, interval 0.5s, biar ga kena error EBUSY/EPERM
      for (let attempt = 1; attempt <= 5; attempt++) {
        try {
          fs.rmSync(dirPath, { recursive: true, force: true })
          logger.info(`[WA] Dir deleted: ${dirPath}`)
          break
        } catch (error: unknown) {
          const err = error as IAny

          if (attempt === 5) {
            logger.error(`[WA] Failed deleting dir ${dirPath} after 5 tries`)
            console.error(err)
          } else {
            await new Promise((resolve) => setTimeout(resolve, 500))
          }
        }
      }
    }
  }

  private async cleanAndRestart(triggerReason: string): Promise<void> {
    if (this.isRestarting) return
    this.isRestarting = true
    this._qrString = undefined

    logger.info(`[WA] Starting 'reset process': ${triggerReason}`)

    try {
      await this.destroyClient()
      await new Promise((resolve) => setTimeout(resolve, 1500))
      await this.clearSessionAndCache()

      this.qrRequested = false

      logger.info("[WA] Restarting initialization..")
      await this.initialize()
    } catch (err) {
      logger.error("[WA] Failed restarting client")
      console.error(err)
    } finally {
      this.isRestarting = false
    }
  }

  private async checkOwnersAuthenticated(): Promise<void> {
    const owners = sockets.getUserIds("owner")

    if (owners.length < 1) return

    for (const userId of owners) {
      zender("system", userId, "wangsaf_web", {
        qr: null,
        isAuthenticated: true
      })
    }
  }

  private async checkOwnersQR(qr: string): Promise<void> {
    const owners = sockets.getUserIds("owner")

    if (owners.length < 1) {
      await this.destroyClient()
      await new Promise((resolve) => setTimeout(resolve, 1500))
      await this.clearSessionAndCache()

      this.qrRequested = false
      this._qrString = undefined
      return
    }

    for (const userId of owners) {
      zender("system", userId, "wangsaf_web", {
        qr: qr ?? null,
        isAuthenticated: this.isAuthenticated
      })
    }
  }

  requestQR(): IWangsafReturn {
    if (!cfg.USE_WHATSAPP) return { isAuthenticated: false, qr: null, disabled: true }

    if (this.qrRequested) {
      return {
        qr: this._qrString,
        isAuthenticated: this.isAuthenticated
      }
    }

    this.initialize()

    return {
      qr: this._qrString,
      isAuthenticated: this.isAuthenticated
    }
  }
}
