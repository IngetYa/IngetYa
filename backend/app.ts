import express, { type Request, type Response, type NextFunction } from "express"
import expressWs from "express-ws"
import { WebSocket } from "ws"
import mongoose from "mongoose"
import session from "express-session"
import MongoStore from "connect-mongo"
import ejs from "ejs"
import cfg from "#cfg"
import { sessionUserBinder } from "#core/binder"
import { IAny } from "#types/LibTypes"
import { startSocketApp } from "#routes/SocketRouter"
import authRouter from "#routes/AuthRouter"
import profileRouter from "#routes/ProfileRouter"
import staffRouter from "#routes/StaffRouter"
import exploreRouter from "#routes/ExploreRouter"
import orderRouter from "#routes/OrderRouter"
import storageRouter from "#routes/StorageRouter"
import messageRouter from "#routes/MessageRouter"
import { webhook } from "#main/webhook/webhook"
import { isProd } from "#lib/gen"
import logger from "#lib/logger"

const server = expressWs(express())

const { app, getWss } = server

const storePromise = mongoose.connection.asPromise().then((conn) => conn.getClient())

app.use(
  session({
    name: "ingetya",
    secret: cfg.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
      maxAge: 1000 * 60 * 60 * 24 * 28,
      sameSite: "strict"
    },
    store: MongoStore.create({
      clientPromise: storePromise,
      dbName: cfg.DB_NAME,
      collectionName: "sessions",
      stringify: false,
      autoRemove: "native"
    })
  })
)

app.use(sessionUserBinder)

app.use(express.static("public"), express.static("static"))

app.set("view engine", "ejs")

app.ws("/socket", (wsClient, req: Request) => {
  const ws = wsClient

  startSocketApp(ws, req)
})

const interval = setInterval(() => {
  getWss().clients.forEach((client) => {
    const ws = client as WebSocket
    if (ws.isAlive === false) {
      return ws.terminate()
    }

    ws.isAlive = false
    ws.ping()
  })
}, 10000)

getWss().on("close", () => {
  clearInterval(interval)
  // [!TODO] end process and send webhook
})

getWss().on("error", () => {
  clearInterval(interval)
  // [!TODO] end process and send webhook
})

app.use("/x/auth", authRouter)
app.use("/x/profile", profileRouter)
app.use("/x/staff", staffRouter)
app.use("/x/explore", exploreRouter)
app.use("/x/orders", orderRouter)
app.use("/x/storage", storageRouter)
app.use("/x/message", messageRouter)

app.get("/build", (req: Request, res: Response, next: NextFunction) => {
  if (isProd) return next()

  res.setHeader("Content-Type", "text/html")

  return res.render("built")
})

app.get("/portal", (req: Request, res: Response) => {
  res.setHeader("Content-Type", "text/html")

  return res.render("portal")
})

app.get("/app", (req: Request, res: Response) => {
  res.setHeader("Content-Type", "text/html")

  return res.render("app")
})

app.get("/staff", (req: Request, res: Response) => {
  res.setHeader("Content-Type", "text/html")

  return res.render("staff")
})

app.get("/", (req: Request, res: Response) => {
  res.setHeader("Content-Type", "text/html")
  return res.render("home")
})

app.use("/", (req: Request, res: Response) => {
  const isJsonRequest = req.headers.accept?.includes("application/json") || req.headers["x-requested-with"] === "XMLHttpRequest"

  if (isJsonRequest) {
    return res.status(404).json({ ok: false, status: 404, code: "not_found", error: "Not Found" })
  }

  return res.status(404).json({
    ok: false,
    status: 404,
    code: "not_found",
    error: "Not Found"
  })

  // ini ntar pake EJS
  // return res.render("error", {
  //   status: 404,
  //   title: "Sorry, this page isn't available.",
  //   text: "Looks like this page is missing."
  // })
})

app.use((err: IAny, req: Request, res: Response, next: NextFunction) => {
  // khawatir server ngang-ngong, kadang jadi goblok.
  // kalo error-nya modelan exception, sering header client
  // kekirim duluan. terpaksa lempar terus ke endpoint selanjutnya
  // padahal gada endpoint selanjutnya. kek anjing kan? but it works!
  if (res.headersSent) return next(err)

  logger.error(err)

  webhook("core_error", {
    author: { name: "Oops!" },
    description: err,
    timestamp: new Date().toISOString()
  })

  const isJsonRequest = req.headers.accept?.includes("application/json") || req.headers["x-requested-with"] === "XMLHttpRequest"

  if (isJsonRequest) {
    if (err.type === "entity.too.large" || err.code === "LIMIT_FILE_SIZE") {
      return res.status(413).json({
        ok: false,
        status: 413,
        code: "entity_too_large"
      })
    }

    return res.status(500).json({
      ok: false,
      status: 500,
      code: "internal_server_error"
    })
  }

  if (err.type === "entity.too.large") {
    return res.status(413).json({
      ok: false,
      status: 413,
      code: "entity_too_large"
    })

    // return res.render("error", {
    //   status: 413,
    //   title: "Your data exceeded the request size limit.",
    //   text: "We're sorry, but we are unable to process your request at this time."
    // })
  }

  return res.status(500).json({
    ok: false,
    status: 500,
    code: "internal_server_error"
  })

  // return res.render("error", {
  //   code: 500,
  //   title: "Internal Server Error.",
  //   text: "Our server is currently experiencing an unexpected issue."
  // })
})

export { app }
