import { Colors } from "@/core/Colors"
import { kel } from "@/core/kel"
import { type IRippleReturn, SetRipple } from "@/lib/Ripple"

export interface TagChipConfig {
  text: string
  count?: number
}

export class TagChip {
  private el!: HTMLDivElement

  private text: string
  private count?: number

  private isActive?: boolean = false

  private rippleCache!: IRippleReturn

  private _onSelected?: (returnText: string) => void

  constructor(config: TagChipConfig) {
    this.text = config.text
    this.count = config.count
    this.createElement()
    this.onClick()
  }
  private createElement(): void {
    this.el = kel("div", "chip")
    const text = kel("div")
    text.innerText = this.text
    this.el.append(text)
    if (this.count) {
      const amount = kel("i")
      amount.innerText = this.count.toString()
      this.el.append(amount)
    }
  }

  private onClick(): void {
    const btnRipple = SetRipple(this.el, {
      color: Colors.yellow,
      run: () => {
        if (this._onSelected) this._onSelected(this.text)
      }
    })

    this.rippleCache = btnRipple
  }
  get category(): string {
    return this.text
  }
  activate(status: boolean = true, scroll?: boolean): void {
    if (this.isActive === status) return

    this.el.classList[status ? "add" : "remove"]("active")
    this.isActive = status

    if (scroll) this.el.scrollIntoView({ behavior: "smooth", block: "center" })
  }

  onSelected(newFunc: (text: string) => void): void {
    this._onSelected = newFunc
  }

  destroy(): void {
    if (this._onSelected) {
      this._onSelected = undefined
    }

    this.rippleCache.stopListener()
    this.el.onclick = null
    this.el.remove()
  }

  get html(): HTMLDivElement {
    return this.el
  }
}
