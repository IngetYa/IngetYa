import { qutor } from "@/core/kel"

const appRoot = document.body

function scrollSection(btn: HTMLAnchorElement): void {
  const sectHash = btn.getAttribute("href") || ""
  const sectId = sectHash.replace("#", "")

  const sect = qutor(`#${sectId}`, appRoot)

  if (sect) sect.scrollIntoView({ behavior: "smooth", block: "start", inline: "start" })
}

export function initNavigation(): void {
  const menuToggle = document.getElementById("menuToggle")
  const navLinks = document.getElementById("navLinks")
  const navScrolls = document.querySelectorAll<HTMLAnchorElement>(".btn-nav")

  if (!menuToggle || !navLinks) return

  const closeMenu = () => {
    navLinks.classList.remove("is-open")
    menuToggle.setAttribute("aria-expanded", "false")
  }

  navScrolls.forEach((btn) => {
    btn.onclick = (e) => {
      closeMenu()

      if (!btn.classList.contains("nav-scroll")) return

      e.preventDefault()
      scrollSection(btn)
    }
  })

  menuToggle.onclick = () => {
    const isOpen = navLinks.classList.toggle("is-open")
    menuToggle.setAttribute("aria-expanded", String(isOpen))
  }

  document.addEventListener("click", (event) => {
    const target = event.target
    if (target instanceof Element === false) return

    if (!target.closest(".site-header")) {
      closeMenu()
    }
  })

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && navLinks.classList.contains("is-open")) {
      closeMenu()
      menuToggle.focus()
    }
  })

  const scrollables = appRoot.querySelectorAll<HTMLAnchorElement>(".x-scroll")
  scrollables.forEach((a) => {
    a.onclick = (e) => {
      e.preventDefault()
      scrollSection(a)
    }
  })
}
