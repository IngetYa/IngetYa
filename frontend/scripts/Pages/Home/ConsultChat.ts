export function initConsultChat(): void {
  const chatFab = document.getElementById("chatFab")
  const chatWidget = document.getElementById("chatWidget")
  const chatMinimizeBtn = document.getElementById("chatMinimizeBtn")
  const footerConsultBtn = document.getElementById("footerConsultBtn")
  const chatInput = document.getElementById("chatInput") as HTMLTextAreaElement | null

  if (!chatFab || !chatWidget || !chatMinimizeBtn) return

  const setOpen = (open: boolean) => {
    chatWidget.classList.toggle("is-open", open)
    chatWidget.setAttribute("aria-hidden", String(!open))
    chatFab.classList.toggle("is-hidden", open)
    chatFab.setAttribute("aria-expanded", String(open))
    document.body.classList.toggle("chat-widget-open", open)

    if (open) {
      chatInput?.focus()
    }
  }

  if (chatInput) {
    chatInput.oninput = () => {
      chatInput.style.height = "auto"
      chatInput.style.height = `${Math.min(chatInput.scrollHeight, 120)}px`
    }
  }

  chatFab.onclick = () => setOpen(true)
  chatMinimizeBtn.onclick = () => setOpen(false)
  if (footerConsultBtn) {
    footerConsultBtn.onclick = () => setOpen(true)
  }

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && chatWidget.classList.contains("is-open")) {
      setOpen(false)
    }
  })
}
