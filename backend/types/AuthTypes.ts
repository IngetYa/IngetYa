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
  phoneNumber: string
  name: string
  code: string
  expiry: number
  deleting?: boolean
  link?: boolean
  rate: number
  cd: number
}
