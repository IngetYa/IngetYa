import qrcode from "qrcode"
import type { IPrimary, IPrimaryConfig } from "@/Pages/Staff/types/StackTypes"
import { StackPrimary } from "../main/StackPrimary"
import { StateManager } from "../core/StateManager"
import { futor, kel } from "@/core/kel"
import { type IStackHierarchy } from "@/core/hierarchy"
import waittime from "@/lib/waittime"
import { getLanguage, lang } from "@/core/languages"
import { SetRipple, type IRippleReturn } from "@/lib/Ripple"
import { formAbort } from "@/lib/modal"
import xhr from "@/lib/xhr"
import db from "../data/db"
import { Colors } from "@/core/Colors"
import { socket } from "@/core/Socket"
import type { IAny } from "@/types/LibTypes"

interface IWangsafReturn {
  qr?: string | null
  isAuthenticated?: boolean
  disabled?: boolean
}

async function createQR(qrString: string): Promise<HTMLCanvasElement | null> {
  const canvas = kel("canvas", "wa-qr")

  const qr = await qrcode
    .toCanvas(canvas, qrString, {
      color: {
        dark: Colors.primary,
        light: Colors.white
      },
      width: 250,
      margin: 2
    })
    .then(() => "ok")
    .catch(() => "error")

  if (qr === "error") return null

  return canvas
}

export class Wangsaf implements IPrimary {
  private el!: HTMLDivElement
  locked: boolean = false
  private anim?: string
  private king: StackPrimary
  manager: StateManager
  private _rippleCaches: IRippleReturn[] = []

  private isDestroyed: boolean = false

  private isLoaded: boolean = false

  private onLoaded?: () => void

  private efield!: HTMLDivElement

  constructor(config: IPrimaryConfig) {
    this.king = config.king
    this.manager = config.manager
    this.anim = config.anim

    this.createElement()
    this.writeData()
  }

  private createElement(): void {
    this.el = kel("div", "AppMain StaffPage StaffWangsaf")
    if (this.anim) {
      this.el.classList.add(this.anim)
      setTimeout(() => this.el.classList.remove(this.anim!), 300)
    }

    this.el.innerHTML = `
    <div class="Header">
      <div class="HeaderMain">
        <div class="Title">
          <h1><i class="fadr fa-qrcode"></i> ${lang("tab_wa")}</h1>
        </div>
      </div>
    </div>

    <div class="FlatList">
      <div class="wa-wrapper">
        <div class="wa-skeleton">
          <div class="skeleton"><i class="fas fa-circle-notch fa-2x fa-spin"></i></div>
        </div>
      </div>
    </div>`

    this.efield = futor(".wa-wrapper", this.el, "div")
  }

  private async writeData(): Promise<void> {
    await waittime(1000)
    const res = await xhr.get("/x/staff/wangsaf-qr")

    this.onSocket()

    this.isLoaded = true

    if (this.onLoaded) {
      this.onLoaded()
      this.onLoaded = undefined
    }

    if (res.status === 403) return this.renderForbidden()

    if (res.ok) {
      const data = res.data as IWangsafReturn

      this.update(data)
    }
  }

  private onSocket(): void {
    socket.addMessageListener("wangsaf_web", (msg) => this.update(msg))
  }

  private renderNotUsed(): void {
    while (this.efield.firstChild) {
      this.efield.firstChild.remove()
    }

    const einfo = kel("div", "wa-info")
    einfo.innerHTML = `<i class="fadr fa-signal-stream-slash"></i> ${lang("wa_not_used")}`

    this.efield.append(einfo)
  }

  private renderForbidden(): void {
    while (this.efield.firstChild) {
      this.efield.firstChild.remove()
    }

    const einfo = kel("div", "wa-info")
    einfo.innerHTML = `<i class="fas fa-do-not-enter"></i> ${lang("wa_forbidden")}`

    this.efield.append(einfo)
  }

  private renderAuthenticated(): void {
    while (this.efield.firstChild) {
      this.efield.firstChild.remove()
    }

    const einfo = kel("div", "wa-info")
    einfo.innerHTML = `<i class="fadr fa-shield-check"></i> ${lang("wa_authenticated")}`

    this.efield.append(einfo)
  }

  private async renderQR(qr: string): Promise<void> {
    while (this.efield.firstChild) {
      this.efield.firstChild.remove()
    }

    const einstruction = kel("div", "wa-instruction")
    const einteraction = kel("div", "wa-interaction")

    this.efield.append(einstruction, einteraction)

    einstruction.innerText = lang("wa_instruction")

    const generatedQR = await createQR(qr)

    if (generatedQR) {
      einteraction.append(generatedQR)
    } else {
      einteraction.append(lang("wa_unsupported"))
    }
  }

  async update(data: IWangsafReturn): Promise<void> {
    if (data.isAuthenticated) return this.renderAuthenticated()
    if (typeof data.qr === "string") return await this.renderQR(data.qr)
    if (data.disabled) return this.renderNotUsed()
  }

  private updateString(): void {}

  private async runHistoryQueue(hierarchy: IStackHierarchy): Promise<void> {
    formAbort()
  }

  async handleHistory(hierarchy: IStackHierarchy): Promise<void> {
    if (this.isLoaded) return await this.runHistoryQueue(hierarchy)

    return new Promise((resolve) => {
      this.onLoaded = async () => {
        await this.runHistoryQueue(hierarchy)
        resolve()
      }
    })
  }

  private deleteList(): void {}

  async destroy(anim?: string): Promise<void> {
    this._rippleCaches.forEach((ripple) => ripple.stopListener())
    this._rippleCaches.splice(0, this._rippleCaches.length)

    socket.removeMessageListener("wangsaf_web")

    if (anim) {
      this.el.classList.add(anim)
      await waittime()
    }

    this.deleteList()

    this.el.remove()
  }

  get html(): HTMLDivElement {
    return this.el
  }
}
