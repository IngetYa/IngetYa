import cfg from "#cfg"
import { rUid, getFileExtension, isTooLarge } from "#lib/gen"
import FileModel from "#models/FileModel"
import { IAny, IResTemp } from "#types/LibTypes"
import { S3Client, PutObjectCommand, HeadObjectCommand, DeleteObjectsCommand } from "@aws-sdk/client-s3"
import { getSignedUrl } from "@aws-sdk/s3-request-presigner"

export const s3 = new S3Client({
  region: "auto",
  endpoint: cfg.S3_ENDPOINT,
  credentials: {
    accessKeyId: cfg.S3_ACCESS_KEY_ID,
    secretAccessKey: cfg.S3_SECRET_ACCESS_KEY
  }
})

interface IUploadURL {
  uploadUrl: string
  fileKey: string
}

export async function generateUploadUrl(folder: string, filename: string, fileType: string, fileSize: number): Promise<IUploadURL> {
  const extension = getFileExtension(filename)

  const upFileName = `${rUid()}${extension}`

  const fileKey = `${folder}/${upFileName}`

  const command = new PutObjectCommand({
    Bucket: cfg.S3_BUCKET_NAME,
    Key: fileKey,
    ContentType: fileType,
    ContentLength: fileSize
  })

  const uploadUrl = await getSignedUrl(s3, command, { expiresIn: 300 })

  return { uploadUrl, fileKey }
}

export async function verifyFileExists(fileKey: string): Promise<string | null> {
  try {
    await s3.send(new HeadObjectCommand({ Bucket: cfg.S3_BUCKET_NAME, Key: fileKey }))

    const fileExists = await FileModel.findOne({ key: fileKey })

    return fileExists?.name || null
  } catch (err: unknown) {
    const error = err as IAny
    console.error(error)
    if (typeof error.name === "string" && error.name === "NotFound") return null
    return null
  }
}

interface IPresignReq {
  filename: string
  fileType: string
  fileSize: number
}

export async function getPresignURL(folder: string, uid: string, roomId: string, s: IPresignReq): Promise<IResTemp> {
  if (typeof s.filename !== "string") return { status: 400 }
  if (typeof s.fileType !== "string") return { status: 400 }
  if (typeof s.fileSize !== "number") return { status: 400 }

  if (isTooLarge(s.fileSize, 2000000)) return { status: 413, code: "entity_too_large" }

  const urlData = await generateUploadUrl(folder, s.filename, s.fileType, s.fileSize)

  const isTemp = uid.startsWith("99") || roomId === uid
  const isSupport = roomId === uid && !uid.startsWith("99")

  const timeRule = isSupport ? 60 * 24 * 3 : 60 * 5

  await FileModel.create({
    key: urlData.fileKey,
    name: s.filename,
    userId: uid,
    roomId: roomId,
    size: s.fileSize,
    expiresAt: isTemp ? Date.now() + 1000 * 60 * timeRule : undefined
  })

  return { status: 200, data: urlData }
}

interface BatchDeleteResult {
  deleted: string[]
  errors: { key: string; message: string }[]
}

export async function deleteS3Files(fileKeys: string[]): Promise<BatchDeleteResult> {
  if (fileKeys.length === 0) {
    return { deleted: [], errors: [] }
  }

  const CHUNK_SIZE = 1000
  const deleted: string[] = []
  const errors: { key: string; message: string }[] = []

  for (let i = 0; i < fileKeys.length; i += CHUNK_SIZE) {
    const chunk = fileKeys.slice(i, i + CHUNK_SIZE)

    const command = new DeleteObjectsCommand({
      Bucket: cfg.S3_BUCKET_NAME,
      Delete: {
        Objects: chunk.map((key) => ({ Key: key })),
        Quiet: false
      }
    })

    const response = await s3.send(command)

    if (response.Deleted) {
      for (const item of response.Deleted) {
        if (item.Key) deleted.push(item.Key)
      }
    }

    if (response.Errors) {
      for (const err of response.Errors) {
        errors.push({
          key: err.Key || "unknown",
          message: err.Message || "Failed deleting object"
        })
      }
    }
  }

  return { deleted, errors }
}
