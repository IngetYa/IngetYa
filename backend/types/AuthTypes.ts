export interface IAuth {
  email: string
  otp: {
    code: string | number
    expiry: number
  }
  deleting?: boolean
  link?: boolean
  rate: number
  cd: number
}

export interface IAuthWA {
  phoneNumber?: string
  lid?: string
  name: string
  code: string
  expiry: number
  state: string
  deleting?: boolean
  link?: boolean
  rate: number
  cd: number
}
