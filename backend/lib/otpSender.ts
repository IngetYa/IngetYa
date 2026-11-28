import { Resend } from "resend"
import { IAny, IReplacerType } from "#types/LibTypes"
import cfg from "../cfg"
import { getFile, replaceStr } from "./gen"
import { webhook } from "#main/webhook/webhook"
import { inspect } from "util"
import waittime from "#core/waittime"
import { Colors } from "discord.js"

interface QueueItem {
  userEmail: string
  genCode: string
  locale?: IAny
}

const resend = new Resend(cfg.RESEND_API_KEY)

const queue: QueueItem[] = []
let isProcessing: boolean = false

async function processEmailCode({ userEmail, genCode, locale }: QueueItem): Promise<void> {
  // const clientId = client_id || shared.lunaConf.clientId

  const lang = typeof locale === "string" && locale === "en" ? "en" : "id"

  const email_path = `./backend/templates/email_otp_${lang}.txt`

  const replacements: IReplacerType = {
    "{code}": genCode,
    "{year}": new Date().getFullYear().toString()
  }

  const email_raw = getFile(email_path)
  const email_file = replaceStr(email_raw!, replacements)

  const email_subject = lang === "en" ? "Your authentication code" : "Kode autentikasi kamu"

  const { data, error } = await resend.emails.send({
    from: `"IngetYa OTP Code" <account@${cfg.RESEND_MAIL_DOMAIN}>`,
    to: [userEmail],
    subject: email_subject,
    html: email_file
  })

  if (error) {
    webhook("errors", {
      title: "Resend API Error",
      color: Colors.Red,
      ts: true,
      description: "```\n" + inspect(error, { depth: 0 }).slice(0, 992) + "\n```"
    })
    return
  }

  webhook("luna-emails", {
    title: "Email Sent:",
    color: Colors.Aqua,
    ts: true,
    description: userEmail + "```\n" + inspect(data, { depth: 0 }).slice(0, 992) + "\n```"
  })
}

async function processQueue(): Promise<void> {
  if (isProcessing) return
  isProcessing = true

  while (queue.length > 0) {
    const nextJob = queue.shift()
    if (nextJob) {
      await processEmailCode(nextJob)
      await waittime(200)
    }
  }

  isProcessing = false
}

export function emailCode(userEmail: string, genCode: string, locale?: IAny) {
  queue.push({ userEmail, genCode, locale })

  processQueue()
}
