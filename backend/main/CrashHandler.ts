import logger from "#lib/logger"
import wa from "../whatsapp/wa"

export function startCrashHandler(): void {
  const isPuppeteerDetachError = (err: unknown): boolean => {
    if (!(err instanceof Error)) return false
    const msg = err.message || ""
    return msg.includes("Attempted to use detached Frame") || msg.includes("Execution context was destroyed") || msg.includes("Target closed") || msg.includes("Session closed")
  }

  process.on("unhandledRejection", async (reason) => {
    if (isPuppeteerDetachError(reason)) {
      await wa.handleDetachedFrameError()
      return
    }
    logger.error("[Process] Unhandled Rejection")
    console.error(reason)
  })

  process.on("uncaughtException", async (err) => {
    if (isPuppeteerDetachError(err)) {
      await wa.handleDetachedFrameError()
      return
    }
    logger.error("[Process] Uncaught Exception")
    console.error(err)
    process.exit(1)
  })
}
