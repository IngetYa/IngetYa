import express, { Request, Response, Router } from "express"
import { getExploreDetail, getPublicProducts } from "#controllers/ExploreController"
import { cooldown } from "#core/cooldown"
import { isUser } from "#core/middlewares"
import { rep } from "#lib/gen"

const router: Router = express.Router()

router.get("/products", isUser, express.json({ limit: "100KB" }), cooldown.user("products", 2000), async (req: Request, res: Response) => {
  const products = rep(await getExploreDetail())

  return res.status(products.status).json(products)
})

router.get("/public-products", express.json({ limit: "100KB" }), cooldown.user("home-products", 1000), async (req: Request, res: Response) => {
  const products = rep(await getPublicProducts())

  return res.status(products.status).json(products)
})

export default router
