import { createOrder, getDriveFolder, getUserOrdersDetail, OrderNotification, updateOrder } from "#controllers/OrderController"
import { cooldown } from "#core/cooldown"
import { isUser } from "#core/middlewares"
import { rep } from "#lib/gen"
import express, { NextFunction, Request, Response, Router } from "express"

const router: Router = express.Router()

router.use(express.json({ limit: "100KB" }))

router.get("/byUser", isUser, cooldown.user("orders", 2000), async (req: Request, res: Response) => {
  const orders = rep(await getUserOrdersDetail(req.user!.id))

  return res.status(orders.status).json(orders)
})

router.post("/create", isUser, cooldown.user("orders", 2000), async (req: Request, res: Response) => {
  const order = rep(await createOrder(req.user!.id, req.body))

  return res.status(order.status).json(order)
})

router.post("/update/:order_id", isUser, cooldown.user("order_data", 2000), async (req: Request, res: Response) => {
  const { order_id } = req.params

  const order = rep(await updateOrder(req.user!.id, order_id.toString(), req.body))

  return res.status(order.status).json(order)
})

router.get("/folder/:order_id", isUser, async (req: Request, res: Response, next: NextFunction) => {
  const { order_id } = req.params

  const acceptType = req.headers.accept?.split(",") || []

  if (!acceptType.some((k) => k === "text/html")) return next()

  const driveFolder = await getDriveFolder(req.user!.id, order_id?.toString())

  if (!driveFolder) return next()

  return res.redirect(driveFolder)
})

router.post("/midtrans/sb/hiccupsraven/devanka/notifications", async (req: Request, res: Response) => {
  const orderNotif = rep(await OrderNotification(req.body))

  return res.status(orderNotif.status).json(orderNotif)
})

router.post("/midtrans/pd/hiccupsraven/devanka/notifications", async (req: Request, res: Response) => {
  const orderNotif = rep(await OrderNotification(req.body, true))

  return res.status(orderNotif.status).json(orderNotif)
})

export default router
