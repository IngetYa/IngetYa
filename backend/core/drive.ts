import cfg from "#cfg"
import logger from "#lib/logger"

interface DriveFileResponse {
  id: string
  name: string
  mimeType: string
  webViewLink?: string
}

interface DrivePermissionResponse {
  id: string
  type: string
  role: string
}

interface CreateFolderOptions {
  folderName: string
  // in case mau bikin folder di dalam folder
  parentFolderId?: string
}

interface TokenResponse {
  access_token: string
  expires_in: number
  scope: string
  token_type: string
}

interface IDriveAccess {
  token?: string
  expiry?: number
}

const DriveAccess: IDriveAccess = {}

export async function getFreshAccessToken(): Promise<string | null> {
  if (DriveAccess.token && DriveAccess.expiry && DriveAccess.expiry > Date.now()) {
    return DriveAccess.token
  }

  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded"
    },
    body: new URLSearchParams({
      client_id: cfg.DRIVE_CLIENT_ID,
      client_secret: cfg.DRIVE_CLIENT_SECRET,
      refresh_token: cfg.DRIVE_REFRESH_TOKEN,
      grant_type: "refresh_token"
    })
  })

  if (!response.ok) {
    const errorData = await response.json()
    logger.error(`Gagal memperbarui access token: ${JSON.stringify(errorData)}`)
    return null
  }

  const data: TokenResponse = await response.json()

  const expire = Date.now() + 1000 * 60 * 50

  const access_token = data.access_token

  DriveAccess.token = access_token
  DriveAccess.expiry = expire

  return access_token
}

export async function createPublicDriveFolder({ folderName, parentFolderId }: CreateFolderOptions): Promise<DriveFileResponse | null> {
  const accessToken = await getFreshAccessToken()
  if (!accessToken) return null

  const headers = {
    Authorization: `Bearer ${accessToken}`,
    "Content-Type": "application/json"
  }

  const metadata: Record<string, unknown> = {
    name: folderName,
    mimeType: "application/vnd.google-apps.folder"
  }

  if (parentFolderId) {
    metadata.parents = [parentFolderId]
  }

  const createResponse = await fetch("https://www.googleapis.com/drive/v3/files?fields=id,name,mimeType,webViewLink", {
    method: "POST",
    headers,
    body: JSON.stringify(metadata)
  })

  if (!createResponse.ok) {
    const errorData = await createResponse.json()

    logger.error(`Gagal bikin folder: ${JSON.stringify(errorData)}`)

    return null
  }

  const folder: DriveFileResponse = await createResponse.json()

  const permissionResponse = await fetch(`https://www.googleapis.com/drive/v3/files/${folder.id}/permissions`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      // 'writer': add, edit, delete file di dalam folder
      role: "writer",
      type: "anyone"
    })
  })

  if (!permissionResponse.ok) {
    const errorData = await permissionResponse.json()

    logger.error(`Folder berhasil (ID: ${folder.id}), tapi gagal ngasih permission: ${JSON.stringify(errorData)}`)

    return null
  }

  const _permission: DrivePermissionResponse = await permissionResponse.json()

  return folder
}

export async function deletePublicDriveFolder(folderId: string): Promise<boolean> {
  const accessToken = await getFreshAccessToken()

  if (!accessToken) return false

  const res = await fetch(`https://www.googleapis.com/drive/v3/files/${folderId}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${accessToken}` }
  })

  if (!res.ok) {
    const errorData = await res.json()

    logger.error(`Gagal hapus folder ${folderId}: ${JSON.stringify(errorData)}`)

    return false
  }

  return true
}
