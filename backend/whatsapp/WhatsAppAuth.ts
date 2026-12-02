import { rUid } from "#lib/gen"
import { IAuthWA } from "#types/AuthTypes"

interface IAuthOTP extends IAuthWA {
  _id: string
}

export class AuthOTP {
  private collections: IAuthOTP[] = []

  private genId(): string {
    return rUid() + this.collections.length
  }

  exists(filter: Partial<IAuthOTP>): boolean {
    const dataKeys = Object.keys(filter)

    const data = this.collections.some((doc) =>
      dataKeys.every((k) => {
        const key = k as keyof IAuthOTP
        return filter[key] === doc[key]
      })
    )

    return data
  }
  find(filter: Partial<IAuthOTP>): IAuthOTP | undefined {
    const dataKeys = Object.keys(filter)

    const data = this.collections.find((doc) =>
      dataKeys.every((k) => {
        const key = k as keyof IAuthOTP
        return filter[key] === doc[key]
      })
    )

    return data
  }

  update(filter: Partial<IAuthOTP>, data: Partial<IAuthOTP>): IAuthOTP | undefined {
    const dataKeys = Object.keys(filter)

    const dataIdx = this.collections.findIndex((doc) =>
      dataKeys.every((k) => {
        const key = k as keyof IAuthOTP
        return filter[key] === doc[key]
      })
    )

    if (dataIdx === -1) return undefined

    Object.assign(this.collections[dataIdx], data)

    return this.collections[dataIdx]
  }

  delete(filter: Partial<IAuthOTP>): boolean {
    const dataKeys = Object.keys(filter)

    const dataIdx = this.collections.findIndex((doc) =>
      dataKeys.every((k) => {
        const key = k as keyof IAuthOTP
        return filter[key] === doc[key]
      })
    )

    if (dataIdx === -1) return false

    this.collections.splice(dataIdx, 1)

    return true
  }

  create(data: IAuthWA): IAuthOTP {
    const newDoc: IAuthOTP = {
      _id: this.genId(),
      ...data
    }

    this.collections.push(newDoc)

    return newDoc
  }
}

export const AuthWA = new AuthOTP()
