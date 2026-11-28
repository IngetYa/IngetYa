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
