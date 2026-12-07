import { eroot, futor, kel } from "@/core/kel"
import { lang } from "@/core/languages"
import { toBase64 } from "@/lib/gen"
import { formAlert, formConfirm } from "@/lib/modal"
import { doTell } from "@/lib/tell"
import { TurnstileService } from "@/lib/Turnstile"
import waittime from "@/lib/waittime"
import xhr from "@/lib/xhr"
import db from "../../data/db"

const emailRegex: RegExp = /^[\w-.]+@([\w-]+\.)+[\w-]{2,4}$/

const strings = {
  processing: () => `<i class="fa-solid fa-circle-notch fa-spin"></i>`,
  login: () => `<i class="fas fa-arrow-right-to-arc"></i> <span>${lang("auth_login")}</span>`,
  verify: () => `<i class="fas fa-arrow-right-to-arc"></i> <span>${lang("auth_verify")}</span>`,
  back: () => `<i class="fas fa-arrow-left"></i> <span>${lang("label_error_back")}</span>`
}

export class EmailLinkForm {
  private el!: HTMLDivElement
  private form!: HTMLFormElement
  private btnLogin!: HTMLButtonElement
  private inpPrimary!: HTMLInputElement
  private groupPrimary!: HTMLDivElement
  private groupCode!: HTMLDivElement
  private formActions!: HTMLDivElement
  private btnBack?: HTMLDivElement
  private inpOtp?: HTMLInputElement

  private isOtpStep: boolean = false
  private submittedTarget: string = ""
  private isBusy: boolean = false
  private turnstileId: string
  private turnstile: TurnstileService

  private resolvePromise?: (linked: boolean) => void

  constructor(private onSuccess?: () => void) {
    this.turnstileId = `turnstile-link-email-${Date.now().toString(36)}`
    this.turnstile = new TurnstileService()
  }

  async open(): Promise<boolean> {
    return await new Promise((resolve) => {
      this.resolvePromise = resolve
      this.createElement()
      this.formListener()
      this.turnstile.render(this.turnstileId).catch(() => {})
      this.inpPrimary.focus()
    })
  }

  private createElement(): void {
    this.el = kel("div", "PortalLogin EmailLinkModal")

    this.el.innerHTML = `<div class="PortalForms"> <form action="/x/auth/login" class="PortalEmail" id="link-email-form"> <div class="f link-form-header"> <div class="title-title"><i class="fajdr fa-envelope"></i> ${lang("auth_email")}</div> <div class="btn btn-close"><i class="fas fa-circle-xmark"></i></div> </div> <div class="f group-primary"></div> <div class="group group-code"></div> <div class="f turnstile-field"><div class="card-turnstile no-turnstile" id="${this.turnstileId}"><span class="icon"><i class="fa-solid fa-circle-notch fa-spin fa-fw"></i></span> <span class="text">${lang("label_turnstile_long")}</span></div></div> <div class="f form-btn-actions"> <button type="submit" class="btn btn-login">${strings.login()}</button> </div> </form> </div>`

    this.form = futor("#link-email-form", this.el, "form")
    this.btnLogin = futor(".btn-login", this.el, "button")
    this.groupPrimary = futor(".group-primary", this.el, "div")
    this.groupCode = futor(".group-code", this.el, "div")
    this.formActions = futor(".form-btn-actions", this.el, "div")

    this.renderPrimaryField()

    const btnClose = futor(".btn-close", this.el)
    btnClose.onclick = () => {
      if (this.isBusy) return
      this.close(false)
    }

    eroot().append(this.el)
  }

  private renderPrimaryField(): void {
    this.groupPrimary.innerHTML = `<label for="link-email" class="label-primary">${lang("auth_email")}</label> <div class="inp"> <div class="inp-icon"><i class="fajdr fa-envelope"></i></div> <input type="email" name="link-email" id="link-email" placeholder="${lang("email_placeholder")}" autocomplete="email" maxlength="1000" required /> </div>`

    this.inpPrimary = futor("#link-email", this.groupPrimary, "input")
  }

  private renderOtpField(): void {
    this.groupCode.innerHTML = `<div class="f"> <label for="link-otp" class="label-otp">${lang("auth_otp_code")}</label> <div class="inp"> <div class="inp-icon"><i class="fajdr fa-lock"></i></div> <input type="text" class="otp" name="link-otp" id="link-otp" placeholder="${lang("otp_placeholder")}" autocomplete="one-time-code" inputmode="numeric" maxlength="12" required /> </div> <div class="sm code-notice">${lang("auth_verification_otp")}</div> </div>`
    this.inpOtp = futor("#link-otp", this.groupCode, "input")

    if (!this.btnBack) {
      this.btnBack = kel("div", "btn btn-back")
      this.btnBack.innerHTML = strings.back()
      this.btnBack.onclick = () => this.handleBackToTarget()
      this.formActions.prepend(this.btnBack)
    }

    this.isOtpStep = true
    this.btnLogin.innerHTML = strings.verify()
    this.inpOtp.focus()
  }

  private clearOtpStep(): void {
    this.groupCode.innerHTML = ""
    this.inpOtp = undefined

    if (this.btnBack) {
      this.btnBack.remove()
      this.btnBack = undefined
    }

    this.isOtpStep = false
    this.submittedTarget = ""
    this.inpPrimary.readOnly = false
    this.btnLogin.innerHTML = strings.login()
    this.inpPrimary.focus()
  }

  private async handleBackToTarget(): Promise<void> {
    if (this.isBusy) return
    this.isBusy = true

    const confirmed = await formConfirm({
      header: lang("label_error_back"),
      msg: lang("auth_otp_back_confirm")
    })

    this.isBusy = false

    if (!confirmed) return

    this.clearOtpStep()
    this.turnstile.reset()
  }

  private formListener(): void {
    this.form.onsubmit = (e) => {
      e.preventDefault()
      this.formHandlePrimary()
    }
  }

  private async formHandlePrimary(): Promise<void> {
    if (this.isBusy) return
    this.isBusy = true

    if (this.isOtpStep) {
      return await this.formHandleOtp()
    }

    this.inpPrimary.readOnly = true

    const formData = new FormData(this.form)
    const token = formData.get("cf-turnstile-response")?.toString() || ""

    if (token.length < 8) {
      await formAlert(lang("turnstile_failed"))
      this.inpPrimary.readOnly = false
      this.isBusy = false
      return
    }

    const email = (formData.get("link-email")?.toString() || "").trim()
    if (!emailRegex.test(email)) {
      await formAlert(lang("email_not_valid"))
      this.inpPrimary.readOnly = false
      this.isBusy = false
      return
    }

    this.btnLogin.innerHTML = strings.processing()

    const queryParams = toBase64({ link: "1" })
    const res = await xhr.post(`/x/auth/sign-in?i=${queryParams}`, { email, token })

    await waittime(1000)

    if (!res.ok) {
      this.btnLogin.innerHTML = strings.login()
      await formAlert(lang(res.code || "error"))
      this.inpPrimary.readOnly = false
      this.isBusy = false
      return
    }

    this.submittedTarget = email
    this.turnstile.reset()
    this.renderOtpField()
    this.isBusy = false
  }

  private async formHandleOtp(): Promise<void> {
    if (!this.inpOtp) {
      this.isBusy = false
      return
    }

    const formData = new FormData(this.form)
    const token = formData.get("cf-turnstile-response")?.toString() || ""

    if (token.length < 8) {
      await formAlert(lang("turnstile_failed"))
      this.isBusy = false
      return
    }

    const otp = (formData.get("link-otp")?.toString() || "").trim()
    if (!otp || otp.length < 4) {
      await formAlert(lang("auth_otp_not_valid"))
      this.isBusy = false
      return
    }

    this.inpOtp.readOnly = true
    this.btnLogin.innerHTML = strings.processing()

    const queryParams = toBase64({ link: "1" })
    const res = await xhr.post(`/x/auth/verify?i=${queryParams}`, {
      email: this.submittedTarget,
      code: Number(otp),
      token
    })

    await waittime(1000)

    if (!res.ok) {
      this.btnLogin.innerHTML = strings.verify()
      await formAlert(lang(res.code || "auth_otp_notfound"))
      this.inpOtp.readOnly = false
      this.isBusy = false
      return
    }

    if (!db.me.data) db.me.data = []
    if (!db.me.data.some((d) => d.provider === "ingetya")) {
      db.me.data.push({
        externalId: db.me.id,
        email: this.submittedTarget,
        name: db.me.name,
        provider: "ingetya",
        linkedAt: Date.now()
      })
    }

    this.onSuccess?.()
    doTell(lang("account_linked"), "jelly-duo regular check")
    this.close(true)
  }

  close(linked: boolean = false): void {
    this.turnstile.remove()
    this.el.remove()
    if (this.resolvePromise) {
      this.resolvePromise(linked)
      this.resolvePromise = undefined
    }
  }
}
