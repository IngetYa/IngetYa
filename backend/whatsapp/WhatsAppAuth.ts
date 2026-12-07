import { rNumber, rUid } from "#lib/gen"
import { IAuthWA } from "#types/AuthTypes"

interface IAuthOTP extends IAuthWA {
  _id: string
}

interface ITrustData {
  state: string
  expiry: number
}

type IAuthTrust = Record<string, ITrustData>

export class AuthOTP {
  private numTrack: number = 0

  private collections: IAuthOTP[] = []

  private trustedStates: IAuthTrust = {}

  private checkExpired(): void {
    Object.keys(this.trustedStates).forEach((k) => {
      const expireTime = this.trustedStates[k].expiry

      const now = Date.now()

      if (now >= expireTime) delete this.trustedStates[k]
    })
  }

  setTrust(state: string): string {
    this.checkExpired()

    const stateId = `69${rNumber(2).toString()}${++this.numTrack}`

    const expiry = Date.now() + 1000 * 60 * 60

    this.trustedStates[stateId] = {
      state,
      expiry
    }

    return stateId
  }

  removeTrust(stateId: string): void {
    delete this.trustedStates[stateId]
  }

  getTrust(stateId: string): ITrustData | undefined | null {
    this.checkExpired()

    return this.trustedStates[stateId]
  }

  private genId(): string {
    return `${rUid()} ${++this.numTrack}`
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
