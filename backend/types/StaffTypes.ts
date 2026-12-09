type BalanceType = "income" | "expense" | "none"

export interface IBalance {
  amount: number
  type: BalanceType
  isRoot?: boolean
  isOrg?: boolean
  createdAt: number
}

export interface ITransaction {
  amount: number
  id: string
  name: string
  desc?: string
  type: BalanceType
  author: string
  timestamp: number
}
