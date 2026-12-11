import xhr from "@/lib/xhr"
import { Item } from "./Components/ItemCard"
import { TagChip } from "./Components/TagChip"
import db from "./data/db"
import { kel } from "@/core/kel"
import { SetRipple } from "@/lib/Ripple"
import waittime from "@/lib/waittime"
import type { IPriceDetail } from "@/types/PaymentTypes"
import type { IProduct } from "@/types/ServiceTypes"

interface HomeCatalogConfig {
  listField: HTMLDivElement
  filterField: HTMLDivElement
}

function createSkeletonItem(): HTMLElement {
  const el = kel("article", "explore-item reveal-item")
  el.innerHTML = `
  <div class="thumbnail theme-rose-champagne">
    <div class="skeleton light">
      <i class="fas fa-circle-notch fa-spin fa-2x"></i>
    </div>
  </div>
  <div class="tags">
    <div class="skeleton light"></div>
  </div>
  <h3 class="name"><div class="skeleton light"></div></h3>
  <div class="item-footer">
    <div class="skeleton light"></div>
    <div class="skeleton light"></div>
  </div>`

  return el
}

function createRetryButton(onClick: () => void, reason?: string): HTMLDivElement {
  const box = kel("div", "fetch-error")

  const p = kel("p", "text-error")
  p.innerHTML = reason || "Terjadi Kesalahan"

  const btn = kel("div", "btn-retry")
  btn.innerHTML = '<i class="fas fa-rotate-right fa-fw"></i> Coba Lagi'

  box.append(p, btn)

  const btnRipple = SetRipple(btn, {
    run: () => {
      onClick()
      btnRipple.stopListener()
      btn.remove()
      box.remove()
    }
  })

  return box
}

export class HomeCatalog {
  private list: Item[] = []
  private tags: TagChip[] = []

  private listField: HTMLDivElement
  private filterField: HTMLDivElement

  constructor(config: HomeCatalogConfig) {
    this.listField = config.listField
    this.filterField = config.filterField
  }

  private async writeData(): Promise<void> {
    this.writeLoading()

    await waittime(1000)

    // const res = await xhr.get("/x/explore/public-products", { retryMs: 2000, statusToRetry: [429, 400, 404, 500, 501, 502, 503, 504, 505] })
    const res = await xhr.get("/x/explore/public-products", { statusToRetry: [429], retryMs: 2000 })

    if (!res.ok) {
      await waittime(1000)
      this.renderRetryButton(res.text)
      return
    }

    this.deleteAllItems()

    const products = res.data.products as IProduct[]
    const price = res.data.price as IPriceDetail

    db.products.add(...products)
    Object.assign(db.price, price)

    this.writeItems()
  }

  private writeLoading(): void {
    for (let i = 0; i < 3; i++) {
      const card = createSkeletonItem()

      this.listField.append(card)
    }
  }

  private deleteAllItems(): void {
    while (this.listField.firstChild) {
      this.listField.firstChild.remove()
    }
  }

  private rewriteData(): void {
    this.deleteAllItems()

    this.writeData()
  }

  private renderRetryButton(reason?: string): void {
    this.deleteAllItems()

    const box = createRetryButton(() => this.rewriteData(), reason)
    this.listField.append(box)
  }

  private writeItems(): void {
    const products = db.products.getAll()

    this.writeCategories()

    for (const product of products) {
      const card = new Item({ product })

      this.list.push(card)

      this.listField.append(card.html)
    }
  }

  private writeCategories(): void {
    const tags = db.products.getCategories()

    for (const tag of tags) {
      const card = new TagChip(tag)

      card.onSelected((text) => this.selectFilter(text))

      this.tags.push(card)

      this.filterField.append(card.html)
    }
  }

  private selectFilter(category?: string): void {
    this.filterProducts(category)

    this.activateFilter(category)
  }

  filterProducts(category?: string): void {
    const products = this.list

    for (const product of products) {
      if (category) {
        product.hide(!product.categories.some((itm) => itm === category))
      } else {
        product.hide(false)
      }
    }
  }

  private activateFilter(category?: string, scroll?: boolean): void {
    const text = category

    const cards = this.tags

    for (const card of cards) {
      card.activate(card.category === text, scroll)
    }
  }

  init(): void {
    this.writeData()
  }
}
