import feeData from "#data/FeeData.json"
import priceDetail from "#data/PriceDetail.json"
import { rNumber, toCurrency } from "#lib/gen"
import BillModel from "#models/BillModel"
import OrderModel from "#models/OrderModel"
import ProductModel from "#models/ProductModel"
import { IMidtransTransferAccept, IPaymentOptions } from "#types/BillTypes"
import { IResTemp } from "#types/LibTypes"
import { IBankFee, IOrderData, IPriceDetail } from "#types/PaymentTypes"
import { IBill, IOrder } from "#types/ServiceTypes"
import { Colors } from "discord.js"
import { getTotalPrice } from "./OrderCommon"
import { webhook } from "./webhook/webhook"
import { createPublicDriveFolder } from "#core/drive"
import cfg from "#cfg"

export async function SimulateOrder(uid: string, s: IOrderData): Promise<IResTemp> {
  const product = await ProductModel.findOne({ id: s.orderProduct }).lean()
  if (!product) {
    return { status: 404 }
  }

  const fees = feeData as IBankFee[]

  const payment = fees.find((validPay) => validPay.id === s.paymentId)
  if (!payment) {
    return { status: 404 }
  }

  const paymentId = s.paymentId

  const pricing = priceDetail as IPriceDetail

  const itemPackage = pricing[`price_${s.orderPackage}`]
  if (typeof itemPackage !== "number") return { status: 404 }

  const itemGuest = pricing[`price_${s.orderGuest}`]
  if (typeof itemGuest !== "number") return { status: 404 }

  let itemBook: number = 0

  if (s.orderBook) {
    const bookPrice = pricing[`price_${s.orderBook}`]
    if (typeof bookPrice !== "number") return { status: 404 }
    itemBook = bookPrice
  }

  const orderSize = await OrderModel.countDocuments()

  const orderId = `${rNumber(3)}${orderSize}`

  const now = new Date()

  const hour12 = 12 * 60 * 60 * 1000
  const expiry = new Date(Date.now() + hour12)

  const orderName = s.orderName

  const orderDrive = await createPublicDriveFolder({ folderName: `IngetYa-Order-${orderId}`, parentFolderId: cfg.DRIVE_PARENT_ID })

  const orderData: IOrder = {
    name: !orderName || orderName.length > 100 ? `Order ${orderId}` : orderName.trim(),
    userId: uid,
    id: orderId,
    paymentId: payment.id,
    productId: product.id,
    package: s.orderPackage,
    guests: s.orderGuest,
    addOns: s.orderBook ? ["book-1"] : undefined,
    status: "draft",
    driveUrl: orderDrive?.webViewLink,
    createdAt: now,
    expiresAt: expiry
  }

  const totalCharge = getTotalPrice(payment, [product.price, itemPackage, itemGuest, itemBook])

  const chargeOptions: Partial<IPaymentOptions> = {
    transaction_details: {
      gross_amount: totalCharge,
      order_id: orderId
    },
    item_details: [
      {
        name: `Tema ${product.name} - Spec ${orderId}`,
        price: totalCharge,
        quantity: 1
      }
    ],
    customer_details: { userId: uid },
    custom_expiry: {
      expiry_duration: 720
    }
  }

  const bankTransfersIds: IMidtransTransferAccept[] = ["bca", "bni", "bri", "permata", "cimb", "other_va"]

  if (bankTransfersIds.some((id) => id === paymentId)) {
    chargeOptions.payment_type = "bank_transfer"
    chargeOptions.bank_transfer = {
      bank: paymentId === "other_va" ? "bri" : paymentId
    }

    // if (paymentId !== "permata") {
    //   chargeOptions.bank_transfer.va_number = BankMethods[paymentId]()
    // }
  }

  if (paymentId === "mandiri") {
    chargeOptions.payment_type = "echannel"
    chargeOptions.echannel = {
      bill_info1: "Payment",
      bill_info2: "IngetYa Digital"
      // bill_key: BankMethods[paymentId]()
    }
  }

  if (paymentId === "qris") {
    chargeOptions.payment_type = "qris"
    chargeOptions.qris = { acquirer: "gopay" }
  }

  const billData: IBill = {
    orderId,
    bypass: true,
    order_id: orderId,
    price: totalCharge,
    gross_amount: totalCharge.toString(),
    userId: uid,
    transaction_status: "settlement",
    settlement_time: new Date().toISOString(),
    expiry_time: new Date(expiry).toISOString(),
    expiresAt: expiry
  }

  await OrderModel.create(orderData)
  await BillModel.create(billData)

  webhook("service_orders", {
    author: { name: `Order ${orderId}` },
    color: Colors.Green,
    description: `**Rp ${toCurrency(totalCharge)}** ${product.name}\n\`${orderName || "[ No Order Name ]"}\`\n*SIMULATION - BUNDLING*`,
    timestamp: new Date().toISOString()
  })

  webhook("service_bills", {
    author: { name: `Bill ${orderId}` },
    color: Colors.Green,
    description: `**Rp ${toCurrency(totalCharge)}**\n\`simulation - settlement\``,
    timestamp: new Date().toISOString()
  })

  return { status: 200, data: { order: orderData, bill: billData } }
}
