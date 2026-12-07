import { Colors } from "@/core/Colors"
import { futor, kel } from "@/core/kel"
import { lang } from "@/core/languages"
import { createRedirect, toText } from "@/lib/gen"
import { SetRipple, type IRippleReturn } from "@/lib/Ripple"
import waittime from "@/lib/waittime"
import type { UserProvider } from "@/types/UserTypes"
import db from "../../data/db"
import { EmailLinkForm } from "./EmailLinkForm"

export interface IProviderOption {
  id: UserProvider
  name: string
  icon: string
}

export const PROVIDERS: IProviderOption[] = [
  { id: "google", name: "Google", icon: `<img src="/assets/providers/google.svg" class="provider-icon" alt="Google" />` },
  { id: "luna", name: "Luna", icon: `<img src="/assets/providers/luna.svg" class="provider-icon" alt="Luna" />` },
  { id: "whatsapp", name: "WhatsApp", icon: `<img src="/assets/providers/whatsapp.svg" class="provider-icon" alt="WhatsApp" />` },
  { id: "ingetya", name: "Email", icon: `<i class="fajdr fa-envelope"></i>` }
]

export interface ILinkedAccountsConfig {
  container: HTMLElement
  isBusy: () => boolean
  setLocked: (locked: boolean) => void
}

export class LinkedAccounts {
  private container: HTMLElement
  private isBusy: () => boolean
  private setLocked: (locked: boolean) => void
  private ripples: IRippleReturn[] = []
  private activeForm?: EmailLinkForm

  constructor(config: ILinkedAccountsConfig) {
    this.container = config.container
    this.isBusy = config.isBusy
    this.setLocked = config.setLocked
  }

  render(): void {
    this.clearRipples()
    while (this.container.firstChild) {
      this.container.firstChild.remove()
    }

    const linkedData = db.me.data || []

    for (const prov of PROVIDERS) {
      const linked = linkedData.find((d) => d.provider === prov.id)
      const detailText = linked ? linked.email || linked.phoneNumber || linked.name || linked.externalId : lang("account_not_linked")

      const item = kel("div", "provider-item")
      item.innerHTML = `
        <div class="provider-info">
          <div class="provider-icon-wrap">${prov.icon}</div>
          <div class="provider-meta">
            <div class="provider-name">${prov.name}</div>
            <div class="provider-detail">${toText(detailText)}</div>
          </div>
        </div>
        <div class="provider-action"></div>`

      const actionWrap = futor(".provider-action", item)

      if (linked) {
        const status = kel("span", "provider-status linked")
        status.innerHTML = `<i class="fajdr fa-circle-check"></i> ${lang("account_linked")}`
        actionWrap.append(status)
      } else {
        const btn = kel("div", "btn btn-link-provider")
        btn.innerHTML = `<i class="fajdr fa-link"></i> <span>${lang("account_link")}</span>`
        const ripple = SetRipple(btn, {
          color: Colors.primaryDark,
          run: async () => {
            if (this.isBusy()) return
            this.setLocked(true)

            if (prov.id === "ingetya") {
              this.activeForm = new EmailLinkForm(() => this.render())
              await this.activeForm.open()
              this.activeForm = undefined
              this.setLocked(false)
              return
            }

            const redirect = createRedirect()
            window.location.href = `/x/auth/${prov.id}?link=1&redirect=${redirect}`
            await waittime(2000)
            this.setLocked(false)
          }
        })
        this.ripples.push(ripple)
        actionWrap.append(btn)
      }

      this.container.append(item)
    }
  }

  private clearRipples(): void {
    this.ripples.forEach((ripple) => ripple.stopListener())
    this.ripples.splice(0, this.ripples.length)
  }

  destroy(): void {
    this.activeForm?.close(false)
    this.activeForm = undefined
    this.clearRipples()
  }
}
