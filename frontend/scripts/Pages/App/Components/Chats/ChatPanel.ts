import { futor, kel, qutor } from "@/core/kel"
import { SetRipple, type IRippleReturn } from "@/lib/Ripple"
import { Chats } from "../../Tabs/SupportChats"
import { StateManager } from "../../core/StateManager"
import db from "../../data/db"
import waittime from "@/lib/waittime"
import xhr from "@/lib/xhr"
import { createRedirect, genUniq, toText } from "@/lib/gen"
import { lang } from "@/core/languages"
import { BubbleCard } from "./MessageCard"
import type { IMessagePaginatedResult, IMessageUser } from "../../API/MessagesAPI"
import { ChatInputAttachment } from "./ChatInputAttachment"
import { selectFile } from "@/core/FilePicker"
import { sendChatMessage } from "@/lib/ChatSender"
import { Orders } from "../../Tabs/Orders"
import { Explore } from "../../Tabs/Explore"
import { socket } from "@/core/Socket"
import type { ChatRoomType } from "@/types/ServiceTypes"

export interface IChatPanelConfig {
  parent: Chats | Orders | Explore
  roomId: string
  roomName: string
  manager: StateManager
  roomType: ChatRoomType
}

export class ChatPanel {
  locked: boolean = false

  private el!: HTMLDivElement

  private parent: Chats | Orders | Explore
  private manager: StateManager

  private roomName: string

  private _rippleCaches: IRippleReturn[] = []

  private isDestroyed: boolean = false

  private isLoaded: boolean = false
  private onLoaded?: () => void

  private roomId: string

  private roomType: ChatRoomType

  private efield!: HTMLDivElement
  private eembed!: HTMLDivElement
  private eactions!: HTMLDivElement
  private eheader!: HTMLDivElement
  private ebox!: HTMLDivElement

  private list: BubbleCard[] = []
  private renderedMessageCount: number = 0
  private isLoadingOlder: boolean = false
  private hasInitialScrolled: boolean = false

  private textarea!: HTMLTextAreaElement

  private attachment?: ChatInputAttachment

  private downed: Set<string> = new Set()

  private panelId: string

  private resizeObserver?: ResizeObserver
  private onWindowResize = () => this.updateMinHeight()
  private onBoxScroll = () => this.handleBoxScroll()

  constructor(config: IChatPanelConfig) {
    this.roomId = config.roomId
    this.roomName = config.roomName
    this.parent = config.parent
    this.manager = config.manager
    this.roomType = config.roomType

    this.panelId = genUniq("string") as string

    this.createElement()
    this.writeData()
    this.onSocket()
    this.btnBackListener()
    this.scrollListener()
    this.textAreaGrowListener()
    this.sendListener()
    this.fileListener()
    this.setupMinHeight()
  }

  private createElement(): void {
    this.el = kel("div", "AppSec ChatPanel")

    this.el.innerHTML = `
    <div class="AppMain-Box">
      <div class="Header">
        <div class="HeaderMain">
          <div class="btn btn-back HistoryBack">
            <i class="fas fa-arrow-left"></i>
          </div>
          <div class="Title">
            <h1>${toText(this.roomName)}</h1>
          </div>
        </div>
      </div>


      <div class="ChatMessages">


        <div class="card card-loading">
          <div class="card-name"><div class="skeleton"></div></div>
          <div class="card-text"><div class="skeleton"></div></div>
          <div class="card-meta"><div class="skeleton"></div></div>
        </div>


      </div>

      <div class="ChatActions">
        <div class="ChatEmbed">
        </div>

        <div class="ChatForm">
          <div class="btn btn-attach">
            <i class="fajdr fa-paperclip"></i>
          </div>

          <textarea name="chat-text-${this.panelId}" id="chat-text-${this.panelId}" placeholder="Type Something" maxlength="3000"></textarea>

          <div class="btn btn-send">
            <i class="fajdr fa-paper-plane"></i>
          </div>

        </div>
      </div>
    </div>`

    this.ebox = futor(".AppMain-Box", this.el, "div")
    this.eheader = futor(".Header", this.el, "div")
    this.efield = futor(".ChatMessages", this.el, "div")
    this.eembed = futor(".ChatEmbed", this.el, "div")
    this.eactions = futor(".ChatActions", this.el, "div")
    this.textarea = futor(`#chat-text-${this.panelId}`, this.el, "textarea")
  }

  private updateMinHeight(): void {
    if (this.isDestroyed || !this.eheader || !this.eactions) return

    const headerHeight = this.eheader.offsetHeight || 0
    const actionsHeight = this.eactions.offsetHeight || 0

    if (headerHeight > 0) {
      this.el.style.setProperty("--header-height", `${headerHeight}px`)
    }
    if (actionsHeight > 0) {
      this.el.style.setProperty("--actions-height", `${actionsHeight}px`)
    }
  }

  private setupMinHeight(): void {
    this.updateMinHeight()
    requestAnimationFrame(() => this.updateMinHeight())

    if (typeof ResizeObserver !== "undefined") {
      this.resizeObserver = new ResizeObserver(() => this.updateMinHeight())
      if (this.eheader) this.resizeObserver.observe(this.eheader)
      if (this.eactions) this.resizeObserver.observe(this.eactions)
    }

    window.addEventListener("resize", this.onWindowResize)
  }

  private renderLoading(): void {
    this.list.forEach((card) => card.destroy())
    this.list.splice(0, this.list.length)
    this.efield.innerHTML = `
      <div class="card card-loading">
        <div class="card-name"><div class="skeleton"></div></div>
        <div class="card-text"><div class="skeleton"></div></div>
        <div class="card-meta"><div class="skeleton"></div></div>
      </div>`
  }

  private renderError(code: string | undefined): void {
    this.list.forEach((card) => card.destroy())
    this.list.splice(0, this.list.length)
    while (this.efield.firstChild) {
      this.efield.firstChild.remove()
    }

    const box = kel("div", "fetch-error")
    box.style.cssText = "display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:1.5rem;width:100%;text-align:center;"

    const p = kel("p", "text-error")
    p.innerHTML = lang(code || "error")

    const btn = kel("div", "btn btn-retry")
    btn.innerHTML = `<i class="fas fa-rotate-right"></i> ${lang("retry")}`
    btn.onclick = () => {
      this.renderLoading()
      this.writeData()
    }

    box.append(p, btn)
    this.efield.append(box)
  }

  private async writeData(): Promise<void> {
    if (!db.messages.isLoaded) {
      await waittime(1000)

      const res = await xhr.get(`/x/message/data/messages/${this.roomId}`, { retryMs: 2000, statusToRetry: [429] })

      if (this.isDestroyed) return

      if (res.status === 401) {
        this.isLoaded = true
        if (this.onLoaded) {
          this.onLoaded()
          this.onLoaded = undefined
        }
        window.location.replace(`/portal?redirect=${createRedirect()}`)
        return
      }

      if (!res.ok) {
        this.isLoaded = true
        this.renderError(res.code)
        if (this.onLoaded) {
          this.onLoaded()
          this.onLoaded = undefined
        }
        return
      }

      if (res.data) {
        const rawData = res.data as IMessagePaginatedResult<IMessageUser>

        const data: IMessagePaginatedResult<IMessageUser> = {
          meta: rawData.meta,
          data: rawData.data.map((k) => ({
            ...k,
            isSent: true
          }))
        }

        db.messages.Meta = data.meta
        db.messages.update(...data.data)
        db.messages.isLoaded = true
      }
    }

    if (this.isDestroyed) return

    this.isLoaded = true

    while (this.efield.firstChild) {
      this.efield.firstChild.remove()
    }

    await this.renderItems()

    if (this.onLoaded) {
      this.onLoaded()
      this.onLoaded = undefined
    }
  }

  private async renderItems(): Promise<void> {
    const allItems = db.messages.getAll()
    const items = allItems.slice(-16)

    if (items.length < 1) {
      this.renderNoMessage()

      if (this.roomType === "order") this.addHelperChat()

      this.renderedMessageCount = this.list.length
      this.hasInitialScrolled = true
      return
    }

    for (const item of items) {
      this.updateChat(item)
    }

    await waittime()

    this.toBottomContent()
    this.renderedMessageCount = this.list.length
    this.hasInitialScrolled = true
  }

  private scrollListener(): void {
    this.ebox.addEventListener("scroll", this.onBoxScroll, { passive: true })
  }

  private handleBoxScroll(): void {
    if (!this.hasInitialScrolled || !this.isLoaded || this.isLoadingOlder || this.isDestroyed) return
    if (this.ebox.scrollTop > 40) return

    const meta = db.messages.Meta
    if (!meta?.hasOlderMessages || !meta.nextCursor) return

    this.loadOlderMessages(meta.nextCursor)
  }

  private async loadOlderMessages(cursor: string): Promise<void> {
    if (this.isLoadingOlder || this.isDestroyed) return
    this.isLoadingOlder = true

    const loader = kel("div", "card card-loading card-loading-older")
    loader.innerHTML = `
      <div class="card-name"><div class="skeleton"></div></div>
      <div class="card-text"><div class="skeleton"></div></div>
      <div class="card-meta"><div class="skeleton"></div></div>`
    this.efield.prepend(loader)

    const res = await xhr.get(`/x/message/data/messages/${this.roomId}/${encodeURIComponent(cursor)}`, {
      retryMs: 2000,
      statusToRetry: [429]
    })

    loader.remove()

    if (this.isDestroyed) {
      this.isLoadingOlder = false
      return
    }

    if (res.status === 401) {
      this.isLoadingOlder = false
      window.location.replace(`/portal?redirect=${createRedirect()}`)
      return
    }

    if (!res.ok || !res.data) {
      this.isLoadingOlder = false
      return
    }

    const rawData = res.data as IMessagePaginatedResult<IMessageUser>
    const olderItems: IMessageUser[] = rawData.data.map((k) => ({
      ...k,
      isSent: true
    }))

    db.messages.Meta = rawData.meta
    db.messages.update(...olderItems)

    const newOlderItems = olderItems.filter((item) => !this.list.some((card) => card.id === item.id || (item.tempId && card.id === item.tempId))).slice(-16)

    if (newOlderItems.length > 0) {
      const prevScrollHeight = this.ebox.scrollHeight
      const prevScrollTop = this.ebox.scrollTop

      const fragment = document.createDocumentFragment()
      const newCards: BubbleCard[] = []

      for (const item of newOlderItems) {
        const card = new BubbleCard({ item, manager: this.manager, panel: this })
        newCards.push(card)
        fragment.append(card.html)
      }

      this.list.unshift(...newCards)
      this.efield.prepend(fragment)
      this.renderedMessageCount = this.list.length

      this.ebox.scrollTop = prevScrollTop + (this.ebox.scrollHeight - prevScrollHeight)
    }

    this.isLoadingOlder = false
  }

  private renderNoMessage(): void {
    const existing = qutor(".NoMessage", this.efield)
    if (existing) return

    const el = kel("div", "NoMessage")
    el.innerHTML = `
      <div class="title">
        <div class="icon"><i class="fajdr fa-comments"></i></div>
        <div class="text">${lang("chat_welcome_title")}</div>
      </div>
      <div class="desc">
        <p>${lang("chat_welcome_desc")}</p>
      </div>`

    this.efield.append(el)
  }

  private updateChat(item: IMessageUser, tempId?: string): void {
    qutor(".NoMessage", this.efield)?.remove()

    const oldCard = this.list.find((k) => k.id === item.id || k.id === tempId)

    if (oldCard) {
      oldCard.updateData(item)

      return
    }

    const card = new BubbleCard({ item: item, manager: this.manager, panel: this })

    this.list.push(card)
    this.renderedMessageCount = this.list.length

    this.efield.append(card.html)
  }

  addHelperChat(): void {
    const textRaw = lang("chat_order_helper")

    const text = textRaw.replace(/{user_name}/g, db.me.name)

    this.updateChat({
      createdAt: Date.now(),
      id: Date.now().toString(36),
      readers: [],
      roomId: this.roomId,
      userId: "0000",
      userName: "Staff Helper",
      isSent: true,
      text: text
    })
  }

  private keyDown(e: KeyboardEvent): void {
    const key = e.key.toLowerCase()
    if (key === "shift") this.downed.add(key)
    if (key === "enter" && this.downed.has("shift")) {
      e.preventDefault()
      this.sendMessage()
    }
  }

  private keyUp(e: KeyboardEvent): void {
    const key = e.key.toLowerCase()
    if (key === "shift" && this.downed.has(key)) this.downed.delete(key)
  }

  private textAreaGrowListener(): void {
    this.textarea.oninput = () => {
      this.textarea.style.height = "calc(1rem + (5px * 5))"
      this.textarea.style.height = `${this.textarea.scrollHeight}px`
    }

    this.textarea.onkeydown = (e) => this.keyDown(e)
    this.textarea.onkeyup = (e) => this.keyUp(e)
  }

  private sendListener(): void {
    const btnSend = futor(".btn-send", this.el)
    btnSend.onclick = () => this.sendMessage()
  }

  private fileListener(): void {
    const btnFile = futor(".btn-attach", this.el)

    this._rippleCaches.push(
      SetRipple(btnFile, {
        run: () => {
          if (this.locked) return
          selectFile("*/*", "single", (file) => this.onFileChosen(file))
        }
      })
    )
  }

  private onFileChosen(rawFile?: File | File[]): void {
    if (!rawFile) return

    const file = Array.isArray(rawFile) ? rawFile[0] : rawFile

    this.updateAttachment(file)
  }

  updateAttachment(file: File): void {
    if (this.attachment) this.attachment.destroy()

    const attach = new ChatInputAttachment(file)
    attach.onCancel(() => (this.attachment = undefined))

    this.attachment = attach

    this.eembed.append(this.attachment.html)
  }

  private sendMessage(): void {
    if (this.locked) return
    const file = this.attachment?.file

    const val = this.textarea.value.trim()

    if (val.length < 1 && !file) return

    if (val.length > 3000) return

    this.textarea.value = ""
    this.focusUserInp()
    this.textarea.style.height = "41px"

    if (this.attachment) {
      this.attachment.destroy()
      this.attachment = undefined
    }

    const tempChatId = Date.now().toString(36)

    const objURL = file ? URL.createObjectURL(file) : undefined

    const msgData: IMessageUser = {
      createdAt: Date.now(),
      id: tempChatId,
      readers: [],
      roomId: this.roomId,
      userId: db.me.id,
      userName: db.me.name,
      text: val,
      fileName: file?.name,
      fileUrl: objURL
    }

    this.updateChat(msgData)

    const url = "/x/message/send"

    sendChatMessage({ text: val, tempId: tempChatId, file, url, roomId: this.roomId! })

    this.toBottomContent()
  }

  private focusUserInp(): void {
    this.textarea.readOnly = true
    this.textarea.focus()

    setTimeout(() => (this.textarea.readOnly = false), 100)
  }

  toBottomContent(): void {
    const field = futor(".AppMain-Box", this.el)
    field.scrollTop = field.scrollHeight
  }

  hide(status: boolean = true): void {
    if (status) {
      this.el.classList.add("hide")
    } else {
      this.el.classList.remove("hide")
    }
  }

  private goHistoryBack(): void {
    if (this.locked) return
    if (this.manager.busy) return

    history.back()
  }

  private btnBackListener(): void {
    const btnBack = futor(".btn-back", this.el)
    const rippleBack = SetRipple(btnBack, {
      run: async () => {
        await waittime(120)
        this.goHistoryBack()
      }
    })

    this._rippleCaches.push(rippleBack)

    const box = futor(".AppMain-Box", this.el)

    this.el.onclick = (e) => {
      const target = e.target

      if (target instanceof HTMLElement && target.classList.contains("AppSec")) {
        this.goHistoryBack()
      } else if (target === box) {
        this.goHistoryBack()
      }
    }
  }

  private textAreaRemoveListener(): void {
    this.textarea.onkeydown = null
    this.textarea.onkeyup = null
    this.textarea.oninput = null
  }

  get html(): HTMLDivElement {
    return this.el
  }

  update(msg: IMessageUser): void {
    if (!msg.id || !msg.userId || !msg.roomId) return
    if (!msg.text && !msg.fileUrl) return

    if (msg.userId === db.me.id) {
      msg.userName = db.me.name
    } else {
      msg.userName = msg.userName || `Staff ${msg.userId}`
    }

    if (this.roomId !== msg.roomId) return

    db.messages.update({ ...msg, isSent: true })
    this.updateChat(msg, msg.tempId)
  }

  private onSocket(): void {
    socket.addMessageListener("chat_message", "chat_panel", (msg) => this.update(msg))
  }

  async destroy(): Promise<void> {
    this._rippleCaches.forEach((ripple) => ripple.stopListener())
    this._rippleCaches.splice(0, this._rippleCaches.length)

    socket.removeMessageListener("chat_message", "chat_panel")

    this.textAreaRemoveListener()

    if (this.resizeObserver) {
      this.resizeObserver.disconnect()
      this.resizeObserver = undefined
    }
    window.removeEventListener("resize", this.onWindowResize)
    this.ebox.removeEventListener("scroll", this.onBoxScroll)

    this.el.classList.add("out")
    this.el.onclick = null

    await waittime()

    db.messages.reset()
    this.isDestroyed = true

    this.el.remove()

    this.parent.setChatPanel()
  }
}
