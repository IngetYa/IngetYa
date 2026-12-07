import { FeeType, IBankFee } from "#types/PaymentTypes"

function getFeeCharge(price: number, fee: number, type: FeeType): number {
  if (type === "flat") return fee

  /**
   * rumus biar kalo fee percent, kita tetep dapet pembayaran bulatnya
   * [[ TAGIHAN = HARGA / (1 - RATE) ]]
   *
   * HARGA   = 10000
   * RATE    = 2% = 2 / 100 = 0.02
   * TAGIHAN = 10000 / (1 - 0.02)
   *         = 10000 / 0.98
   *         = 10204.0816
   *         = 10205
   */

  const rate = fee / 100

  const finalRate = price / (1 - rate)

  const finalPrice = Math.ceil(finalRate)

  return finalPrice - price
}

export function getTotalPrice(fee: IBankFee, itemPrices: number[]): number {
  const subTotal = itemPrices.reduce((a, b) => a + b, 0)

  const feeAmount = fee.fee.charge
  const feeType = fee.fee.type

  const feeCharge = getFeeCharge(subTotal, feeAmount, feeType)

  const amountTotal = subTotal + feeCharge

  return amountTotal
}
