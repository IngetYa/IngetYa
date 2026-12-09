import logger from "#lib/logger"
import FileModel from "#models/FileModel"
import { deleteS3Files } from "./s3"

let isStarted: boolean = false

async function cleanFiles(): Promise<void> {
  logger.info("Cleaning Files..")

  const files = await FileModel.find({ expiresAt: { $lt: Date.now() } }, { _id: 0, key: 1 }).lean()

  const fileKeys = files.map((k) => k.key)

  const { deleted, errors } = await deleteS3Files(fileKeys)

  if (errors.length >= 1) {
    const errText = errors.map((k) => `${k.key}: ${k.message}`).join("\n")

    logger.error(`Error Deleting File(s)\n${errText}`)
  }

  if (deleted.length >= 1) {
    logger.success(`[CU] Deleted S3 files: ${deleted.join(", ")}`)

    await FileModel.deleteMany({ key: { $in: deleted } })
  }
}

async function startCleaning(): Promise<void> {
  if (!isStarted) return

  await cleanFiles()
}

const HOUR_6 = 1000 * 60 * 60 * 6

setInterval(() => startCleaning(), HOUR_6)

export function setCleanUp(status: boolean): void {
  isStarted = status

  if (status === true) startCleaning()
}
