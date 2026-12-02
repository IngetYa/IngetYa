import type { IAny, IResponse, IRequestType } from "@/types/LibTypes"
import waittime from "@/lib/waittime"

async function efetch(method: IRequestType, url: string, s?: IAny, isFile?: boolean): Promise<IResponse> {
  const bodyInit: string | FormData | undefined = await new Promise((resolve) => {
    if (!s) return resolve(undefined)

    if (isFile) {
      const formData = new FormData()
      for (const key in s) {
        const item = s[key]
        if (item instanceof File || typeof item === "string") formData.append(key, s[key])
      }

      return resolve(formData)
    }

    return resolve(JSON.stringify(s))
  })

  const headersInit: HeadersInit = {
    Accept: "application/json"
  }

  if (!isFile) headersInit["Content-Type"] = "application/json"

  try {
    const response = await fetch(url, {
      method,
      headers: headersInit,
      body: bodyInit
    })
      .then((res) => {
        return res.json()
      })
      .then((res) => {
        return res
      })
      .catch((err) => {
        return { ok: false, code: "request_timeout", status: 408, errors: err }
      })
    return response
  } catch (err) {
    return { ok: false, code: "request_timeout", status: 408, errors: err }
  }
}

interface IFetchOptions {
  statusToRetry?: number[]
  isFile?: boolean
  retryMs?: number
}

async function handleFetch(method: IRequestType, ref: string, s?: IAny, options?: IFetchOptions): Promise<IResponse> {
  const response = await efetch(method, ref, s)

  const status = response.status

  const retryList = options?.statusToRetry || []

  const ms = options?.retryMs || 1000

  if (retryList.some((k) => k === status)) {
    await waittime(ms)
    return handleFetch(method, ref, s, options)
  }

  return response
}

export default {
  async get(ref: string, options?: IFetchOptions): Promise<IResponse> {
    return await handleFetch("GET", ref, undefined, options)
  },
  async post(ref: string, s?: IAny, options?: IFetchOptions): Promise<IResponse> {
    return await handleFetch("POST", ref, s, options)
  }
}
