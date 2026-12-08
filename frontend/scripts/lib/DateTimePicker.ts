import "@/scss/lib/_DateTimePicker.scss"
import { eroot, kel } from "@/core/kel"
import { lang } from "@/core/languages"
import waittime from "@/lib/waittime"

const ITEM_HEIGHT = 40

let _onPickerAbort: (() => void) | undefined

export function pickerAbort(): void {
  if (_onPickerAbort) {
    _onPickerAbort()
    _onPickerAbort = undefined
  }
}

export interface IDateValue {
  year: number
  month: number
  day: number
  formatted: string
  display: string
  date: Date
}

export interface ITimeValue {
  hours: number
  minutes: number
  seconds: number
  formatted: string
  display: string
}

export interface IDatePickerOptions {
  initial?: Date | { year: number; month: number; day: number }
  minYear?: number
  maxYear?: number
  labels?: {
    year?: string
    month?: string
    day?: string
    cancel?: string
    set?: string
  }
}

export interface ITimePickerOptions {
  initial?: { hours: number; minutes: number; seconds?: number } | string
  useSecond?: boolean
  labels?: {
    hours?: string
    minute?: string
    second?: string
    cancel?: string
    set?: string
  }
}

function pad2(n: number): string {
  return n.toString().padStart(2, "0")
}

function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate()
}

interface IWheelColumn {
  el: HTMLDivElement
  getValue: () => number
  setItems: (items: number[], selectedValue: number) => void
  destroy: () => void
}

function createWheelColumn(initialItems: number[], initialValue: number, formatFn: (val: number) => string, onChange?: (val: number) => void): IWheelColumn {
  const col = kel("div", "dtp-col")
  let items = [...initialItems]
  let currentValue = initialValue
  let currentIndex = Math.max(0, items.indexOf(initialValue))
  let scrollTimer: ReturnType<typeof setTimeout> | undefined
  let wheelDelta = 0
  let wheelTimer: ReturnType<typeof setTimeout> | undefined
  let isProgrammaticScroll = false

  const renderItems = () => {
    while (col.firstChild) {
      col.firstChild.remove()
    }

    const topSpacer = kel("div", "dtp-spacer")
    col.append(topSpacer)

    items.forEach((val, idx) => {
      const itemEl = kel("div", "dtp-item")
      itemEl.dataset.value = val.toString()
      itemEl.innerText = formatFn(val)
      if (val === currentValue) itemEl.classList.add("active")

      itemEl.onclick = () => {
        snapToIndex(idx, true)
      }
      col.append(itemEl)
    })

    const bottomSpacer = kel("div", "dtp-spacer")
    col.append(bottomSpacer)
  }

  const updateActiveClass = (val: number) => {
    const children = col.querySelectorAll(".dtp-item")
    children.forEach((node) => {
      const nodeVal = Number((node as HTMLElement).dataset.value)
      node.classList[nodeVal === val ? "add" : "remove"]("active")
    })
  }

  const commitIndex = (idx: number, notify: boolean = true) => {
    const clampedIdx = Math.min(items.length - 1, Math.max(0, idx))
    const nextVal = items[clampedIdx]
    if (nextVal === undefined) return

    const changed = nextVal !== currentValue
    currentIndex = clampedIdx
    currentValue = nextVal
    updateActiveClass(currentValue)

    if (notify && changed) {
      onChange?.(currentValue)
    }
  }

  const snapToIndex = (idx: number, smooth: boolean = true) => {
    const clampedIdx = Math.min(items.length - 1, Math.max(0, idx))
    const targetTop = clampedIdx * ITEM_HEIGHT
    commitIndex(clampedIdx, true)

    if (Math.abs(col.scrollTop - targetTop) > 1) {
      isProgrammaticScroll = true
      col.scrollTo({ top: targetTop, behavior: smooth ? "smooth" : "auto" })
    }
  }

  const scrollToValue = (val: number) => {
    const idx = Math.max(0, items.indexOf(val))
    currentIndex = idx
    currentValue = items[idx] ?? items[0]
    col.scrollTop = idx * ITEM_HEIGHT
    updateActiveClass(currentValue)
  }

  const finalizeScroll = () => {
    if (isProgrammaticScroll) {
      isProgrammaticScroll = false
      return
    }
    const snappedIdx = Math.min(items.length - 1, Math.max(0, Math.round(col.scrollTop / ITEM_HEIGHT)))
    snapToIndex(snappedIdx, true)
  }

  const onWheel = (e: WheelEvent) => {
    e.preventDefault()
    wheelDelta += e.deltaY

    if (wheelTimer) clearTimeout(wheelTimer)
    wheelTimer = setTimeout(() => {
      wheelDelta = 0
    }, 150)

    if (Math.abs(wheelDelta) >= 35) {
      const step = Math.sign(wheelDelta)
      wheelDelta = 0
      snapToIndex(currentIndex + step, true)
    }
  }

  const onScroll = () => {
    if (isProgrammaticScroll) {
      if (scrollTimer) clearTimeout(scrollTimer)
      scrollTimer = setTimeout(() => {
        isProgrammaticScroll = false
      }, 120)
      return
    }

    const idx = Math.min(items.length - 1, Math.max(0, Math.round(col.scrollTop / ITEM_HEIGHT)))
    const nextVal = items[idx]
    if (nextVal !== undefined && nextVal !== currentValue) {
      currentIndex = idx
      currentValue = nextVal
      updateActiveClass(currentValue)
    }

    if (scrollTimer) clearTimeout(scrollTimer)
    scrollTimer = setTimeout(() => {
      finalizeScroll()
    }, 120)
  }

  const onScrollEnd = () => {
    if (scrollTimer) clearTimeout(scrollTimer)
    finalizeScroll()
  }

  col.addEventListener("wheel", onWheel, { passive: false })
  col.addEventListener("scroll", onScroll, { passive: true })
  col.addEventListener("scrollend", onScrollEnd)
  renderItems()
  requestAnimationFrame(() => scrollToValue(initialValue))

  return {
    el: col,
    getValue: () => currentValue,
    setItems: (newItems: number[], selectedValue: number) => {
      const clamped = Math.min(newItems[newItems.length - 1], Math.max(newItems[0], selectedValue))
      items = [...newItems]
      currentValue = clamped
      renderItems()
      scrollToValue(clamped)
    },
    destroy: () => {
      if (scrollTimer) clearTimeout(scrollTimer)
      if (wheelTimer) clearTimeout(wheelTimer)
      col.removeEventListener("wheel", onWheel)
      col.removeEventListener("scroll", onScroll)
      col.removeEventListener("scrollend", onScrollEnd)
    }
  }
}

export class DatePicker {
  private options: IDatePickerOptions

  constructor(options: IDatePickerOptions = {}) {
    this.options = options
  }

  async open(): Promise<IDateValue | null> {
    return await new Promise((resolve) => {
      const now = new Date()
      let initYear = now.getFullYear()
      let initMonth = now.getMonth() + 1
      let initDay = now.getDate()

      if (this.options.initial instanceof Date && !isNaN(this.options.initial.getTime())) {
        initYear = this.options.initial.getFullYear()
        initMonth = this.options.initial.getMonth() + 1
        initDay = this.options.initial.getDate()
      } else if (this.options.initial && !(this.options.initial instanceof Date)) {
        initYear = this.options.initial.year
        initMonth = this.options.initial.month
        initDay = this.options.initial.day
      }

      const minYear = this.options.minYear ?? Math.min(initYear, now.getFullYear() - 50)
      const maxYear = this.options.maxYear ?? Math.max(initYear, now.getFullYear() + 20)

      const years = Array.from({ length: maxYear - minYear + 1 }, (_, i) => minYear + i)
      const months = Array.from({ length: 12 }, (_, i) => i + 1)
      const getDays = (y: number, m: number) => Array.from({ length: daysInMonth(y, m) }, (_, i) => i + 1)

      const overlay = kel("div", "dtp-overlay")
      const card = kel("div", "dtp-card")

      const headers = kel("div", "dtp-headers")
      headers.innerHTML = `
        <div class="dtp-header-cell">${this.options.labels?.year || "Year"}</div>
        <div class="dtp-header-cell">${this.options.labels?.month || "Month"}</div>
        <div class="dtp-header-cell">${this.options.labels?.day || "Day"}</div>`

      const wheels = kel("div", "dtp-wheels")
      const highlight = kel("div", "dtp-highlight")
      const fadeTop = kel("div", "dtp-fade-top")
      const fadeBottom = kel("div", "dtp-fade-bottom")

      // eslint-disable-next-line prefer-const
      let dayCol: IWheelColumn

      const syncDays = () => {
        const y = yearCol.getValue()
        const m = monthCol.getValue()
        const d = dayCol.getValue()
        dayCol.setItems(getDays(y, m), d)
      }

      const yearCol = createWheelColumn(years, initYear, (v) => v.toString(), syncDays)
      const monthCol = createWheelColumn(months, initMonth, (v) => pad2(v), syncDays)
      dayCol = createWheelColumn(getDays(initYear, initMonth), initDay, (v) => pad2(v))

      wheels.append(highlight, fadeTop, fadeBottom, yearCol.el, monthCol.el, dayCol.el)

      const footer = kel("div", "dtp-footer")
      const btnCancel = kel("button", "dtp-btn dtp-btn-cancel")
      btnCancel.type = "button"
      btnCancel.innerText = this.options.labels?.cancel || lang("cancel")

      const btnSet = kel("button", "dtp-btn dtp-btn-set")
      btnSet.type = "button"
      btnSet.innerText = this.options.labels?.set || "Set"

      footer.append(btnCancel, btnSet)
      card.append(headers, wheels, footer)
      overlay.append(card)

      let closed = false
      const close = async (result: IDateValue | null) => {
        if (closed) return
        closed = true
        _onPickerAbort = undefined
        yearCol.destroy()
        monthCol.destroy()
        dayCol.destroy()
        overlay.classList.add("out")
        await waittime(180)
        overlay.remove()
        resolve(result)
      }

      _onPickerAbort = () => close(null)

      btnCancel.onclick = () => close(null)
      overlay.onclick = (e) => {
        if (e.target === overlay) close(null)
      }

      btnSet.onclick = () => {
        const year = yearCol.getValue()
        const month = monthCol.getValue()
        const day = dayCol.getValue()
        close({
          year,
          month,
          day,
          formatted: `${year}-${pad2(month)}-${pad2(day)}`,
          display: `${year} : ${pad2(month)} : ${pad2(day)}`,
          date: new Date(year, month - 1, day)
        })
      }

      eroot().append(overlay)
    })
  }
}

export class TimePicker {
  private options: ITimePickerOptions

  constructor(options: ITimePickerOptions = {}) {
    this.options = options
  }

  async open(): Promise<ITimeValue | null> {
    return await new Promise((resolve) => {
      const useSecond = Boolean(this.options.useSecond)

      let initHours = 0
      let initMinutes = 0
      let initSeconds = 0

      if (typeof this.options.initial === "string" && this.options.initial.includes(":")) {
        const [h, m, s] = this.options.initial.split(":").map((v) => Number(v.trim()) || 0)
        initHours = Math.min(23, Math.max(0, h))
        initMinutes = Math.min(59, Math.max(0, m))
        initSeconds = useSecond ? Math.min(59, Math.max(0, s)) : 0
      } else if (this.options.initial && typeof this.options.initial === "object") {
        initHours = Math.min(23, Math.max(0, this.options.initial.hours))
        initMinutes = Math.min(59, Math.max(0, this.options.initial.minutes))
        initSeconds = useSecond ? Math.min(59, Math.max(0, this.options.initial.seconds || 0)) : 0
      }

      const hours = Array.from({ length: 24 }, (_, i) => i)
      const minutes = Array.from({ length: 60 }, (_, i) => i)
      const seconds = Array.from({ length: 60 }, (_, i) => i)

      const overlay = kel("div", "dtp-overlay")
      const card = kel("div", useSecond ? "dtp-card" : "dtp-card two-cols")

      const headers = kel("div", "dtp-headers")
      headers.innerHTML = `
        <div class="dtp-header-cell">${this.options.labels?.hours || "Hours"}</div>
        <div class="dtp-header-cell">${this.options.labels?.minute || "Minute"}</div>
        ${useSecond ? `<div class="dtp-header-cell">${this.options.labels?.second || "Second"}</div>` : ""}`

      const wheels = kel("div", "dtp-wheels")
      const highlight = kel("div", "dtp-highlight")
      const fadeTop = kel("div", "dtp-fade-top")
      const fadeBottom = kel("div", "dtp-fade-bottom")

      const hourCol = createWheelColumn(hours, initHours, (v) => pad2(v))
      const minuteCol = createWheelColumn(minutes, initMinutes, (v) => pad2(v))
      const secondCol = useSecond ? createWheelColumn(seconds, initSeconds, (v) => pad2(v)) : undefined

      wheels.append(highlight, fadeTop, fadeBottom, hourCol.el, minuteCol.el)
      if (secondCol) wheels.append(secondCol.el)

      const footer = kel("div", "dtp-footer")
      const btnCancel = kel("button", "dtp-btn dtp-btn-cancel")
      btnCancel.type = "button"
      btnCancel.innerText = this.options.labels?.cancel || lang("cancel")

      const btnSet = kel("button", "dtp-btn dtp-btn-set")
      btnSet.type = "button"
      btnSet.innerText = this.options.labels?.set || "Set"

      footer.append(btnCancel, btnSet)
      card.append(headers, wheels, footer)
      overlay.append(card)

      let closed = false
      const close = async (result: ITimeValue | null) => {
        if (closed) return
        closed = true
        _onPickerAbort = undefined
        hourCol.destroy()
        minuteCol.destroy()
        secondCol?.destroy()
        overlay.classList.add("out")
        await waittime(180)
        overlay.remove()
        resolve(result)
      }

      _onPickerAbort = () => close(null)

      btnCancel.onclick = () => close(null)
      overlay.onclick = (e) => {
        if (e.target === overlay) close(null)
      }

      btnSet.onclick = () => {
        const h = hourCol.getValue()
        const m = minuteCol.getValue()
        const s = useSecond && secondCol ? secondCol.getValue() : 0
        close({
          hours: h,
          minutes: m,
          seconds: s,
          formatted: `${pad2(h)}:${pad2(m)}:${pad2(s)}`,
          display: useSecond ? `${pad2(h)} : ${pad2(m)} : ${pad2(s)}` : `${pad2(h)} : ${pad2(m)}`
        })
      }

      eroot().append(overlay)
    })
  }
}

export async function pickDate(options?: IDatePickerOptions): Promise<IDateValue | null> {
  return await new DatePicker(options).open()
}

export async function pickTime(options?: ITimePickerOptions): Promise<ITimeValue | null> {
  return await new TimePicker(options).open()
}
