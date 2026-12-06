import type { IPriceDetail } from "@/types/PaymentTypes"
import { ProductsAPI } from "../API/ProductAPI"

type LocalDBType = {
  products: ProductsAPI
  price: IPriceDetail
}
const db: LocalDBType = {
  products: new ProductsAPI(),
  price: {
    "price_book-1": 7610000,
    "price_guest-1": 7610000,
    "price_guest-2": 7610000,
    "price_guest-3": 7610000,
    "price_guest-4": 7610000,
    "price_month-1": 7610000,
    "price_month-2": 7610000
  }
}

export default db
