import { futor, kel } from "@/core/kel"
import { toCurrency, toText } from "@/lib/gen"
import type { IProduct } from "@/types/ServiceTypes"
import db from "../data/db"

interface ItemConfig {
  product: IProduct
}

export class Item {
  private el!: HTMLElement

  private product: IProduct

  constructor(config: ItemConfig) {
    this.product = config.product

    this.createElement()
    this.writeCategory()
  }

  private createElement(): void {
    this.el = kel("article", "explore-item reveal-item")
    this.el.innerHTML = /* html */ `
    <div class="thumbnail">
      <img src="${this.product.image}" alt="${this.product.name}" />
    </div>
    <div class="tags">
    </div>
    <h3 class="name">${toText(this.product.name)}</h3>
    <div class="item-footer">
      <div class="price">${toCurrency(this.product.price + db.price["price_month-1"])}</div>
      <div class="item-actions">

        <a href="${this.product.previewUrl}" target="_blank" rel="noopener noreferrer" class="btn btn-wine-outline btn-sm preview-btn">Preview</a>
        <a href="/app#explore/buy/${this.product.id}" class="btn btn-primary btn-sm">Pilih</a>
      </div>
    </div>`
  }

  private writeCategory(): void {
    const etags = futor(".tags", this.el)

    const tags = this.product.categories

    this.el.setAttribute("data-category", tags.join(" "))

    for (const tag of tags) {
      const etag = kel("div", "tag")
      etag.innerText = tag

      etags.append(etag)
    }
  }

  get id(): string {
    return this.product.id
  }

  get name(): string {
    return this.product.name
  }

  get categories(): string[] {
    return this.product.categories || []
  }

  hide(status: boolean = true): void {
    this.el.classList[status ? "add" : "remove"]("hide")
  }

  get html(): HTMLElement {
    return this.el
  }
}
