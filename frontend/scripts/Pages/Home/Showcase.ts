import { futor } from "@/core/kel"

const appRoot = document.body
const COUNTDOWN_INTERVAL_MS = 65 * 1000
let countdownTimer: ReturnType<typeof setInterval> | undefined

function setEventDate(target: number): void {
  const eMockDate = futor(".mock-date", appRoot)
  const eMockTime = futor(".mock-time", appRoot)

  const formattedDate = new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric"
  }).format(new Date(target))

  const formattedTime = new Intl.DateTimeFormat("id-ID", {
    hour: "2-digit",
    minute: "2-digit"
  }).format(new Date(target))

  eMockDate.innerHTML = formattedDate
  eMockTime.innerHTML = `Pukul ${formattedTime} (Waktu Lokal)`
}

function setCountDown(now: number, target: number): void {
  const eMockCountDown = futor(".mock-countdown", appRoot)
  const diff = Math.max(0, target - now)

  const days = Math.floor(diff / (1000 * 60 * 60 * 24))
  const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60))
  const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60))

  eMockCountDown.innerHTML = `<div><strong>${days}</strong><span>Hari</span></div>
  <div><strong>${hours}</strong><span>Jam</span></div>
  <div><strong>${minutes}</strong><span>Menit</span></div>`
}

export function startShowcase(): void {
  if (countdownTimer) {
    clearInterval(countdownTimer)
    countdownTimer = undefined
  }

  const aDay = 1000 * 60 * 60 * 24

  const ms = Math.floor(Math.random() * aDay)

  const now = Date.now()
  const target = now + aDay * 28 + ms

  setEventDate(target)
  setCountDown(now, target)

  countdownTimer = setInterval(() => {
    setCountDown(Date.now(), target)
  }, COUNTDOWN_INTERVAL_MS)
}
