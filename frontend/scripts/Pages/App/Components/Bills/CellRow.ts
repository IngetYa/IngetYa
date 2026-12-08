import type { IBill, IOrder } from "@/types/ServiceTypes"
import { Bills } from "../../Tabs/Bills"
import { type IRippleReturn } from "@/lib/Ripple"
import { kel } from "@/core/kel"
import { toText } from "@/lib/gen"
import db from "../../data/db"
import { lang } from "@/core/languages"
import sdate from "@/lib/sdate"

export interface CellRowConfig {
  bills: Bills
  bill: IBill
}

export class CellRow {
  private el!: HTMLDivElement

  private bills: Bills
  private bill: IBill

  private order: IOrder

  private _rippleCaches: IRippleReturn[] = []

  constructor(config: CellRowConfig) {
    this.bills = config.bills
    this.bill = config.bill

    this.order = db.orders.find(this.bill.orderId)!

    this.createElement()
    this.clickListener()
  }

  private createElement(): void {
    this.el = kel("tr")
    this.reCreateCell()
  }

  private reCreateCell(): void {
    const status = this.bill.transaction_status

    this.el.innerHTML = `
    <td>#${this.bill.orderId}</td>
    <td><span class="status ${status}">${lang("status_" + status)}</span></td>
    <td class="name">${toText(this.order.name)}</td>
    <td>${sdate.datetime(this.order.createdAt)}</td>`
  }

  private clickListener(): void {
    this.el.onclick = () => {
      if (this.bills.manager.busy) return
      if (this.bills.locked) return

      this.bills.manager.next({ path: `#bills/peek/${this.bill.orderId}` })
    }
  }

  get orderId(): string {
    return this.bill.orderId
  }

  get orderName(): string {
    return this.order.name
  }

  activate(status: boolean = true): void {
    this.el.classList[status ? "remove" : "add"]("hide")
  }

  updateBill(msg: IBill): void {
    this.bill = msg
    this.reCreateCell()
  }

  updateOrder(msg: IOrder): void {
    this.order = msg
    this.reCreateCell()
  }

  destroy(): void {
    this._rippleCaches.forEach((btn) => btn.stopListener())
    this._rippleCaches.splice(0, this._rippleCaches.length)

    this.el.remove()
  }

  hide(status: boolean = true): void {
    this.el.classList[status ? "add" : "remove"]("hide")
  }

  get html(): HTMLDivElement {
    return this.el
  }
}

export class NoDataCellRow {
  private el!: HTMLDivElement

  private bills: Bills

  private _rippleCaches: IRippleReturn[] = []

  constructor(config: Partial<CellRowConfig>) {
    this.bills = config.bills!

    this.createElement()
  }

  private createElement(): void {
    this.el = kel("tr", "cell-empty")

    this.el.innerHTML = `<td colspan="4">${lang("bill_nodata")}</td>`
  }

  get orderId(): string {
    return "nodata"
  }

  get orderName(): string {
    return "nodata"
  }

  activate(status: boolean = true): void {
    this.el.classList[status ? "remove" : "add"]("hide")
  }

  destroy(): void {
    this._rippleCaches.forEach((btn) => btn.stopListener())
    this._rippleCaches.splice(0, this._rippleCaches.length)

    this.el.remove()
  }

  hide(status: boolean = true): void {
    this.el.classList[status ? "add" : "remove"]("hide")
  }

  get html(): HTMLDivElement {
    return this.el
  }
}
