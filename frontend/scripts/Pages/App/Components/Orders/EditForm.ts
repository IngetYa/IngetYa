import waittime from "@/lib/waittime"
import { StateManager } from "../../core/StateManager"
import { futor, kel } from "@/core/kel"
import { lang } from "@/core/languages"
import type { IOrder } from "@/types/ServiceTypes"
import { type IRippleReturn, SetRipple } from "@/lib/Ripple"
import { Orders } from "../../Tabs/Orders"
import { Colors } from "@/core/Colors"
import { toText } from "@/lib/gen"
import { formAlert, formLoading } from "@/lib/modal"
import { doTell } from "@/lib/tell"
import xhr from "@/lib/xhr"
import { pickDate, pickerAbort, pickTime } from "@/lib/DateTimePicker"
import sdate from "@/lib/sdate"
import db from "../../data/db"

export interface EditFormConfig {
  manager: StateManager
  orders: Orders
  order: IOrder
}

export class EditForm {
  private el!: HTMLDivElement

  locked: boolean = false

  manager: StateManager
  private orders: Orders
  private order: IOrder

  private _rippleCaches: IRippleReturn[] = []

  private selectedDate?: string
  private selectedTime?: string

  constructor(config: EditFormConfig) {
    this.manager = config.manager
    this.orders = config.orders
    this.order = config.order

    this.createElement()
    this.writeValues()
    this.btnBackListener()
    this.portalAssetsListener()
    this.portalPlanListener()
    this.dateTimePickerListener()
    this.formListener()
    this.inpSlugListener()
  }

  private createElement(): void {
    this.el = kel("div", "AppSec Cart EditOrderForm")

    const assetsPath = `/x/orders/folder/${encodeURIComponent(this.order.id)}`

    const planPath = `#orders/plan/${encodeURIComponent(this.order.id)}`

    this.el.innerHTML = `
    <div class="AppMain-Box">
      <div class="Header">
        <div class="HeaderMain">
          <div class="btn btn-back HistoryBack">
            <i class="far fa-arrow-left fa-fw"></i>
          </div>
          <div class="Title">
            <h1><i class="fadr fa-pen-to-square"></i> ${lang("order_your_order")}</h1>
          </div>
        </div>
      </div>

      <div class="FlatList">
        <form action="/x/orders/update/${toText(this.order.id)}" method="post" class="iform inlined relative no-bg no-pad" id="edit-order-form">
          <div class="box">

            <div class="f">
              <a href="${planPath}" class="portal-assets-card portal-action-plan">
                <div class="portal-assets-left">
                  <div class="portal-assets-icon">
                    <i class="fa-jelly-duo fa-regular fa-paper-plane"></i>
                  </div>
                  <div class="portal-assets-meta">
                    <div class="portal-assets-title">${lang("order_plan_title")}</div>
                    <div class="portal-assets-desc">${lang("order_plan_desc")}</div>
                  </div>
                </div>
                <div class="portal-assets-cta">
                  <span>${lang("order_plan_open")}</span>
                </div>
              </a>
            </div>

            <div class="f">
              <a href="${assetsPath}" target="_blank" rel="noopener noreferrer" class="portal-assets-card portal-action-assets">
                <div class="portal-assets-left">
                  <div class="portal-assets-icon">
                    <i class="fadr fa-folder-open"></i>
                  </div>
                  <div class="portal-assets-meta">
                    <div class="portal-assets-title">${lang("order_assets_title")}</div>
                    <div class="portal-assets-desc">${lang("order_assets_desc")}</div>
                  </div>
                </div>
                <div class="portal-assets-cta">
                  <span>${lang("order_assets_open")}</span>
                  <i class="fas fa-arrow-up-right-from-square"></i>
                </div>
              </a>
            </div>

            <div class="f">
              <div class="i">
                <label for="order-name">${lang("label_cart_order_name")}</label>
                <div class="inp">
                  <input type="text" name="order-name" id="order-name" placeholder="${lang("placeholder_cart_order_name")}" maxlength="120" autocomplete="off" required />
                </div>
              </div>
            </div>

            <div class="f">
              <div class="i">
                <label for="order-slug">${lang("label_order_slug")}</label>
                <div class="inp">
                  <div class="inp-ic">
                    <span>ingetya.net/u/</span>
                    <input type="text" name="order-slug" id="order-slug" placeholder="${lang("placeholder_order_slug")}" maxlength="80" autocomplete="off" />
                  </div>
                </div>
              </div>
            </div>

            <div class="f">
              <div class="i">
                <label for="event-date-text">${lang("label_order_event_date")}</label>
                <div class="inp">
                  <div class="inp-ic">
                    <span><i class="fas fa-calendar-days"></i></span>
                    <input type="text" name="event-date-text" id="event-date-text" placeholder="--" readonly />
                    <input type="hidden" name="order-event-date" id="order-event-date" />
                  </div>
                </div>
              </div>
            </div>

            <div class="f">
              <div class="i">
                <div class="btn date-picker btn-pick-date">
                  ${lang("label_order_btn_date")}
                </div>
              </div>
              <div class="i">
                <div class="btn date-picker btn-pick-time">
                  ${lang("label_order_btn_time")}
                </div>
              </div>
            </div>

            <div class="f">
              <div class="s">
                <button type="submit" class="btn btn-ok btn-save">
                  <i class="fas fa-floppy-disk"></i> <span>${lang("btn_order_save")}</span>
                </button>
              </div>
            </div>
          </div>
        </form>
      </div>
    </div>`
  }

  private updateEventDateDisplay(): void {
    const inpText = futor("#event-date-text", this.el, "input")
    const inpHidden = futor("#order-event-date", this.el, "input")

    if (!this.selectedDate) {
      inpText.value = ""
      inpHidden.value = ""
      return
    }

    const combinedStr = `${this.selectedDate}T${this.selectedTime || "00:00:00"}`
    const parsed = new Date(combinedStr)
    if (isNaN(parsed.getTime())) {
      inpText.value = ""
      inpHidden.value = ""
      return
    }

    inpText.value = sdate.datetime(parsed)
    inpHidden.value = combinedStr
  }

  private writeValues(): void {
    const inpName = futor("#order-name", this.el, "input")
    inpName.value = this.order.name || ""

    const inpSlug = futor("#order-slug", this.el, "input")
    inpSlug.value = this.order.slug || ""

    if (this.order.eventDate) {
      const parsed = new Date(this.order.eventDate)
      if (!isNaN(parsed.getTime())) {
        const y = parsed.getFullYear()
        const m = (parsed.getMonth() + 1).toString().padStart(2, "0")
        const d = parsed.getDate().toString().padStart(2, "0")
        this.selectedDate = `${y}-${m}-${d}`

        const hh = parsed.getHours().toString().padStart(2, "0")
        const mm = parsed.getMinutes().toString().padStart(2, "0")
        const ss = parsed.getSeconds().toString().padStart(2, "0")
        this.selectedTime = `${hh}:${mm}:${ss}`
      }
    }

    this.updateEventDateDisplay()
  }

  private dateTimePickerListener(): void {
    const btnDate = futor(".btn-pick-date", this.el)
    const dateRipple = SetRipple(btnDate, {
      color: Colors.yellow,
      run: async () => {
        if (this.locked || this.manager.busy) return
        this.locked = true

        const initial = this.selectedDate ? new Date(`${this.selectedDate}T00:00:00`) : undefined
        const picked = await pickDate({
          initial,
          labels: {
            year: lang("dt_year"),
            month: lang("dt_month"),
            day: lang("dt_day")
          }
        })
        if (picked) {
          this.selectedDate = picked.formatted
          this.updateEventDateDisplay()
        }

        this.locked = false
      }
    })
    this._rippleCaches.push(dateRipple)

    const btnTime = futor(".btn-pick-time", this.el)
    const timeRipple = SetRipple(btnTime, {
      color: Colors.yellow,
      run: async () => {
        if (this.locked || this.manager.busy) return
        this.locked = true

        const picked = await pickTime({
          initial: this.selectedTime,
          labels: {
            hours: lang("dt_hours"),
            minute: lang("dt_minutes")
          }
        })
        if (picked) {
          if (!this.selectedDate) {
            const now = new Date()
            const y = now.getFullYear()
            const m = (now.getMonth() + 1).toString().padStart(2, "0")
            const d = now.getDate().toString().padStart(2, "0")
            this.selectedDate = `${y}-${m}-${d}`
          }
          this.selectedTime = picked.formatted
          this.updateEventDateDisplay()
        }

        this.locked = false
      }
    })
    this._rippleCaches.push(timeRipple)
  }

  private portalAssetsListener(): void {
    const portalLink = futor(".portal-action-assets", this.el, "a")
    const ripple = SetRipple(portalLink, {
      color: Colors.primaryDark,
      run: async () => {
        if (this.locked || this.manager.busy) return
        await waittime(120)
        window.open(`/x/orders/folder/${encodeURIComponent(this.order.id)}`, "_blank", "nofollow,noopener,noreferrer")
      }
    })

    this._rippleCaches.push(ripple)
  }

  private portalPlanListener(): void {
    const portalLink = futor(".portal-action-plan", this.el, "a")
    const ripple = SetRipple(portalLink, {
      color: Colors.primaryDark,
      run: async () => {
        if (this.locked || this.manager.busy) return
        await waittime(120)
        history.back()
        await waittime()
        window.location.href = `#orders/plan/${encodeURIComponent(this.order.id)}`
      }
    })

    this._rippleCaches.push(ripple)
  }

  private formListener(): void {
    const form = futor("#edit-order-form", this.el, "form")
    form.onsubmit = async (e) => {
      e.preventDefault()

      if (this.locked || this.manager.busy) return
      this.locked = true

      const formData = new FormData(form)
      const name = (formData.get("order-name")?.toString() || "").trim()
      const slug = (formData.get("order-slug")?.toString() || "").trim().toLowerCase()
      const eventDateValue = (formData.get("order-event-date")?.toString() || "").trim() || undefined

      if (name.length < 2 || name.length > 120) {
        await formAlert(lang("alert_order_name_length"))
        this.locked = false
        return
      }

      const slugRegex = /^[a-z0-9-]+$/

      if (slug && !slugRegex.test(slug)) {
        await formAlert(lang("alert_order_slug_invalid"))
        this.locked = false
        return
      }

      const payload = {
        name,
        slug: slug || undefined,
        eventDate: eventDateValue ? new Date(eventDateValue).getTime() : undefined
      }

      const res = await formLoading(xhr.post(`/x/orders/update/${this.order.id}`, payload))

      if (!res.ok) {
        const msg = lang(res.code || "error").replace(/{slug}/g, slug || "-")
        await formAlert(msg)
        this.locked = false
        return
      }

      this.order.name = name
      this.order.slug = slug || undefined
      this.order.eventDate = eventDateValue ? new Date(eventDateValue).getTime() : undefined

      db.orders.update(this.order)
      this.orders.updateOrders(this.order)

      doTell(lang("order_edit_saved"), "jelly-duo regular check")

      this.locked = false
    }
  }

  private inpSlugListener(): void {
    const slugReplacer = /[^a-zA-Z0-9]+/g

    const inp = futor("#order-slug", this.el, "input")
    inp.oninput = () => {
      inp.value = inp.value.replace(slugReplacer, "-")
    }
  }

  get html(): HTMLDivElement {
    return this.el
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

      const isElement = target instanceof Node
      if (!isElement) return
      if (box.contains(target)) return

      this.goHistoryBack()
    }
  }

  lock(status: boolean = true): void {
    this.locked = status
  }

  async destroy(): Promise<void> {
    pickerAbort()
    this._rippleCaches.forEach((ripple) => ripple.stopListener())
    this._rippleCaches.splice(0, this._rippleCaches.length)

    this.el.classList.add("out")
    this.el.onclick = null

    await waittime()

    this.el.remove()

    this.orders.setEditForm()
  }
}
