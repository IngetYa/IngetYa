import { app } from "./app"
import cfg from "#cfg"
import logger from "#lib/logger"
import MongoConnection from "#core/database"
import bot from "#core/bot"
import { startCrashHandler } from "#main/CrashHandler"
import wa from "./whatsapp/wa"
import { setCleanUp } from "#core/cleanUp"

const PORT = cfg.APP_PORT

async function startWhatsApp(): Promise<void> {
  startCrashHandler()

  await wa.initialize().catch((err) => {
    logger.error("[WA] Fatal error running handler")
    console.error(err)
    process.exit(1)
  })
}

async function startServer(): Promise<void> {
  if (cfg.USE_WHATSAPP) startWhatsApp()

  setCleanUp(true)

  app.listen(PORT, () => {
    logger.info(`[APP] HOME >> http://localhost:${PORT}`)
    logger.info(`[APP] PORTAL >> http://localhost:${PORT}/portal`)
    logger.info(`[APP] APP >> http://localhost:${PORT}/app`)
    logger.info(`[APP] STAFF >> http://localhost:${PORT}/staff`)
    logger.success("[APP] Running ✔✔✔")
  })
}

const mongoConnection = new MongoConnection(cfg.DB_URI, cfg.DB_NAME)

mongoConnection.connect(() => bot.start(startServer))
