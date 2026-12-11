import { eroot, futor, kel } from "@/core/kel"
import { type IStackHierarchy } from "@/core/hierarchy"
import { type IRippleReturn } from "@/lib/Ripple"
import { formAbort } from "@/lib/modal"
import db from "../data/db"
import xhr from "@/lib/xhr"
import { createRedirect } from "@/lib/gen"
import type { IConvoPaginatedResult } from "../API/ConvoAPI"
import type { IConvo } from "@/types/ServiceTypes"
import { ConvoCard, NoDataConvoCard } from "../Components/Chats/ConvoCard"
import { StateManager } from "../core/StateManager"
import waittime from "@/lib/waittime"
import { StackPrimary } from "../main/StackPrimary"
import type { IPrimaryConfig } from "../types/StackTypes"
import { lang } from "@/core/languages"
import { ChatPanel } from "../Components/Chats/ChatPanel"
import type { IAny } from "@/types/LibTypes"

export class Chats {
  private el!: HTMLDivElement
  locked: boolean = false
  private anim?: string
  private king: StackPrimary
  manager: StateManager

  private _rippleCaches: IRippleReturn[] = []

  private isDestroyed: boolean = false

  private list: (ConvoCard | NoDataConvoCard)[] = []

  private isLoaded: boolean = false
  private isLoadingOlder: boolean = false
  private onLoaded?: () => void

  private efield!: HTMLDivElement

  private ChatPanel?: ChatPanel

  private onListScroll = () => this.handleListScroll()

  constructor(config: IPrimaryConfig) {
    this.king = config.king
    this.manager = config.manager
    this.anim = config.anim

    this.createElement()
    this.scrollListener()
    this.writeData()
  }

  private createElement(): void {
    this.el = kel("div", "AppMain SupportChats")

    if (this.anim) {
      this.el.classList.add(this.anim)
      setTimeout(() => this.el.classList.remove(this.anim!), 300)
    }

    this.el.innerHTML = `
    <div class="Header">
      <div class="HeaderMain">
        <div class="Title">
          <h1><i class="fajdr fa-comment-dots"></i> ${lang("tab_chats")}</h1>
        </div>
      </div>
      <div class="Search">
        <div class="inp">
          <div class="icon"><i class="fajdr fa-magnifying-glass"></i></div>
          <input type="text" class="input-search-orders" placeholder="Cari room atau ID" readonly />
          <div class="btn btn-search-orders">${lang("search")}</div>
        </div>
      </div>
    </div>

    <div class="FlatList">
      <div class="List">


        <div class="UserCard">
          <div class="UserProfile">
            <div class="avatar skeleton"></div>
            <div class="info">
              <div class="name"><div class="skeleton"></div></div>
              <div class="snippet"><div class="skeleton"></div></div>
            </div>
          </div>
          <div class="UserStatus">
            <div class="time"><div class="skeleton"></div></div>
          </div>
        </div>

        <div class="UserCard">
          <div class="UserProfile">
            <div class="avatar skeleton"></div>
            <div class="info">
              <div class="name"><div class="skeleton"></div></div>
              <div class="snippet"><div class="skeleton"></div></div>
            </div>
          </div>
          <div class="UserStatus">
            <div class="time"><div class="skeleton"></div></div>
          </div>
        </div>


      </div>
    </div>`

    this.efield = futor(".FlatList .List", this.el, "div")
  }

  private renderLoading(): void {
    this.deleteList()
    this.efield.innerHTML = `
      <div class="UserCard">
        <div class="UserProfile">
          <div class="avatar skeleton"></div>
          <div class="info">
            <div class="name"><div class="skeleton"></div></div>
            <div class="snippet"><div class="skeleton"></div></div>
          </div>
        </div>
        <div class="UserStatus">
          <div class="time"><div class="skeleton"></div></div>
        </div>
      </div>
      <div class="UserCard">
        <div class="UserProfile">
          <div class="avatar skeleton"></div>
          <div class="info">
            <div class="name"><div class="skeleton"></div></div>
            <div class="snippet"><div class="skeleton"></div></div>
          </div>
        </div>
        <div class="UserStatus">
          <div class="time"><div class="skeleton"></div></div>
        </div>
      </div>`
  }

  private renderError(code: string | undefined): void {
    this.deleteList()
    while (this.efield.firstChild) {
      this.efield.firstChild.remove()
    }

    const box = kel("div", "fetch-error")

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
    if (!db.convo.isLoaded) {
      await waittime(1000)

      const res = await xhr.get(`/x/message/data/convo`, { statusToRetry: [429], retryMs: 2000 })

      if (res.status === 401) {
        if (!this.isDestroyed) {
          this.isLoaded = true
          if (this.onLoaded) {
            this.onLoaded()
            this.onLoaded = undefined
          }
        }
        window.location.replace(`/portal?redirect=${createRedirect()}`)
        return
      }

      if (!res.ok) {
        if (this.isDestroyed) return
        this.isLoaded = true
        this.renderError(res.code)
        if (this.onLoaded) {
          this.onLoaded()
          this.onLoaded = undefined
        }
        return
      }

      if (res.data) {
        const data = res.data as IConvoPaginatedResult<IConvo>

        db.convo.Meta = data.meta
        db.convo.update(...data.data)
        db.convo.isLoaded = true
      }
    }

    if (this.isDestroyed) return

    this.isLoaded = true

    while (this.efield.firstChild) {
      this.efield.firstChild.remove()
    }

    this.renderItems()

    if (this.onLoaded) {
      this.onLoaded()
      this.onLoaded = undefined
    }
  }

  private renderItems(): void {
    const items = db.convo.getAll().filter((item) => item.userId === db.me.id)

    for (const item of items) {
      const card = new ConvoCard({ convo: this, item, manager: this.manager })
      card.onClick(() => {
        this.onCardClick(item)
      })

      this.list.push(card)

      this.efield.append(card.html)
    }

    this.writeNoData(items)
  }

  private scrollListener(): void {
    this.el.addEventListener("scroll", this.onListScroll, { passive: true })
  }

  private handleListScroll(): void {
    if (!this.isLoaded || this.isLoadingOlder || this.isDestroyed) return
    if (this.ChatPanel) return

    const meta = db.convo.Meta
    if (!meta?.hasOlderRooms || !meta.nextCursor) return

    const remainingBottom = this.el.scrollHeight - (this.el.scrollTop + this.el.clientHeight)
    if (remainingBottom > 60) return

    this.loadOlderRooms(meta.nextCursor)
  }

  private async loadOlderRooms(cursor: string): Promise<void> {
    if (this.isLoadingOlder || this.isDestroyed) return
    this.isLoadingOlder = true

    const loader = kel("div", "UserCard UserCard-loading-older")
    loader.innerHTML = `
      <div class="UserProfile">
        <div class="avatar skeleton"></div>
        <div class="info">
          <div class="name"><div class="skeleton"></div></div>
          <div class="snippet"><div class="skeleton"></div></div>
        </div>
      </div>
      <div class="UserStatus">
        <div class="time"><div class="skeleton"></div></div>
      </div>`
    this.efield.append(loader)

    const res = await xhr.get(`/x/message/data/convo/${encodeURIComponent(cursor)}`, {
      statusToRetry: [429],
      retryMs: 2000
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

    const data = res.data as IConvoPaginatedResult<IConvo>

    db.convo.Meta = data.meta
    db.convo.update(...data.data)

    this.syncConvoCards()
    this.isLoadingOlder = false
  }

  private syncConvoCards(): void {
    const items = db.convo.getAll().filter((item) => item.userId === db.me.id)

    this.writeNoData(items)

    items.forEach((item, index) => {
      let card = this.list.find((k): k is ConvoCard => k instanceof ConvoCard && k.id === item.id)

      if (card) {
        card.updateItem(item)
      } else {
        card = new ConvoCard({ convo: this, item, manager: this.manager })
        card.onClick(() => {
          this.onCardClick(item)
        })
        this.list.push(card)
      }

      const currentAtPos = this.efield.children[index]
      if (currentAtPos !== card.html) {
        if (currentAtPos) {
          this.efield.insertBefore(card.html, currentAtPos)
        } else {
          this.efield.append(card.html)
        }
      }
    })
  }

  private onCardClick(item: IConvo): void {
    if (this.locked || this.manager.busy) return

    this.manager.next({ path: `#chats/room/${item.id}` })
  }

  private writeNoData(rooms: IConvo[]): void {
    const oldCard = this.list.find((k) => k.id === "nodata")

    if (rooms.length < 1) {
      if (oldCard) return

      const nodataCard = new NoDataConvoCard({ convo: this })
      nodataCard.onConsult(() => {
        if (this.locked || this.manager.busy) return
        this.manager.next({ path: `#chats/room/${db.me.id}` })
      })

      this.list.push(nodataCard)

      return this.efield.prepend(nodataCard.html)
    }

    if (oldCard) oldCard.destroy()
  }

  private async startChatPanel(sub: string): Promise<void> {
    const convoData = db.convo.find(sub)

    if (convoData && convoData.userId !== db.me.id) return
    if (!convoData && sub !== db.me.id) return

    this.hide()
    this.king.tabs.hide()

    const roomName = convoData?.roomName || convoData?.userName || lang("chat_consult_room_name")

    const chatPanel = new ChatPanel({ roomId: sub, parent: this, manager: this.manager, roomName, roomType: convoData?.roomType || "support" })

    this.setChatPanel(chatPanel)

    eroot().append(chatPanel.html)

    await waittime()
  }

  setChatPanel(chatPanel?: ChatPanel) {
    this.ChatPanel = chatPanel
  }

  private async runHistoryQueue(hierarchy: IStackHierarchy): Promise<void> {
    formAbort()

    const { section, sub } = hierarchy

    if (this.ChatPanel) {
      this.king.tabs.hide(false)
      this.hide(false)
      await this.ChatPanel.destroy()
    }

    if (!section) return

    if (section === "room") {
      if (!sub) return

      await this.startChatPanel(sub)
    }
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

  private async hide(status: boolean = true): Promise<void> {
    if (status) {
      this.el.classList.add("stackOut2")
      await waittime()
      this.el.classList.add("hide")
      this.el.classList.remove("stackOut2")
      return
    }

    this.el.classList.add("stackIn2")
    this.el.classList.remove("hide")
    await waittime()
    this.el.classList.remove("stackIn2")
  }

  get html(): HTMLDivElement {
    return this.el
  }

  private deleteList(): void {
    this.list.forEach((card) => card.destroy())
    this.list.splice(0, this.list.length)
  }

  updateSocket(msg: IAny): void {
    if (!msg || msg.type !== "chat_message" || this.isDestroyed || !this.isLoaded) return

    const roomId = msg.roomId as string | undefined
    if (!roomId) return

    const updatedConvo = db.convo.find(roomId)
    if (!updatedConvo || updatedConvo.userId !== db.me.id) return

    const nodataCard = this.list.find((k) => k.id === "nodata")
    if (nodataCard) {
      nodataCard.destroy()
      const idx = this.list.indexOf(nodataCard)
      if (idx !== -1) this.list.splice(idx, 1)
    }

    const existingCard = this.list.find((k): k is ConvoCard => k instanceof ConvoCard && k.id === roomId)

    if (existingCard) {
      existingCard.updateItem(updatedConvo)
      if (this.efield.firstChild !== existingCard.html) {
        this.efield.prepend(existingCard.html)
      }
      return
    }

    const card = new ConvoCard({ convo: this, item: updatedConvo, manager: this.manager })
    card.onClick(() => {
      this.onCardClick(updatedConvo)
    })

    this.list.push(card)
    this.efield.prepend(card.html)
  }

  async destroy(anim?: string): Promise<void> {
    this.isDestroyed = true
    this.el.removeEventListener("scroll", this.onListScroll)
    this._rippleCaches.forEach((r) => r.stopListener())
    this._rippleCaches.splice(0, this._rippleCaches.length)

    if (this.ChatPanel) {
      await this.ChatPanel.destroy()
    }

    if (anim) {
      this.el.classList.add(anim)
      await waittime()
    }

    this.deleteList()

    this.el.remove()
  }
}
