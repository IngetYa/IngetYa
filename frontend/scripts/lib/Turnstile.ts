import type { IAny } from "@/types/LibTypes"
import turnstileConfig from "../../../config/turnstile.json"
import waittime from "./waittime"
import { kel } from "@/core/kel"

declare global {
  interface Window {
    turnstile: IAny
  }
}

export class TurnstileService {
  private siteKey: string
  private widgetId: string | null = null
  private token: string | null = null

  private onTurnstileSuccess?: (token: string) => void

  constructor() {
    this.siteKey = turnstileConfig.sitekey_pass
  }

  private async checkConnection(): Promise<boolean> {
    const url = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"

    const isOk = await fetch(url)
      .then((res) => {
        if (res.ok) return true
        return false
      })
      .catch(() => {
        return false
      })

    return isOk
  }

  async render(containerId: string): Promise<string> {
    if (typeof window.turnstile === "undefined") {
      await waittime(1000)

      deleteTurnstileScript()
      await waittime(1000)

      setTurnstileScript()
      await waittime(2000)

      console.clear()

      return await this.render(containerId)
    }
    return new Promise((resolve, reject) => {
      if (this.widgetId) {
        this.remove()
      }

      const container = document.getElementById(containerId)
      if (!container) {
        const errMsg = `[Turnstile] Failure: Container ${containerId} is not found.`
        return reject(new Error(errMsg))
      }

      container.classList.remove("no-turnstile")
      container.innerHTML = ""

      try {
        this.widgetId = window.turnstile.render(container, {
          sitekey: this.siteKey,
          theme: "light",
          size: "flexible",
          appearance: "execute",
          callback: (token: string) => {
            this.token = token
            resolve(token)
            if (this.onTurnstileSuccess) {
              this.onTurnstileSuccess(token)
              this.onTurnstileSuccess = undefined
            }
          },

          "error-callback": (errorCode: IAny) => {
            const errMsg = `[Turnstile] Failure: Failed widget validation. (Code: ${errorCode})`
            this.token = null
            reject(new Error(errMsg))
          },

          "unsupported-callback": () => {
            const errMsg = "[Turnstile] Failure: Browser is not supported."
            this.token = null
            reject(new Error(errMsg))
          },

          "expired-callback": () => {
            this.token = null
            this.reset()
          }
        })
      } catch (error) {
        reject(error)
      }
    })
  }

  onSuccess(callBackFunc?: (token: string) => void): void {
    this.onTurnstileSuccess = callBackFunc
  }

  getToken(): string | null {
    return this.token
  }

  reset(): void {
    if (this.widgetId && window.turnstile) {
      window.turnstile.reset(this.widgetId)
      this.token = null
    }
  }

  remove(): void {
    if (this.widgetId && window.turnstile) {
      window.turnstile.remove(this.widgetId)
      this.widgetId = null
      this.token = null
    }
  }
}

function setTurnstileScript(): void {
  const existed = document.querySelector("#turnstilescript")
  if (existed) return

  const element = kel("script")
  element.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
  element.type = "text/javascript"
  element.defer = true
  element.async = true
  element.id = "turnstilescript"

  document.head.appendChild(element)
}

export function deleteTurnstileScript(): void {
  const element = document.querySelector("#turnstilescript")
  if (element) element.remove()
}
