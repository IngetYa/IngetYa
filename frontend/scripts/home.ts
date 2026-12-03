import "webfont-awesome-pro/css/fontawesome.css"
import "webfont-awesome-pro/css/brands.css"
import "webfont-awesome-pro/css/solid.css"
import "webfont-awesome-pro/css/jelly-duo-regular.css"
import "webfont-awesome-pro/css/duotone-regular.css"
import "@/scss/home.scss"

const menuToggle = document.getElementById("menuToggle")!
const navLinks = document.getElementById("navLinks")!

menuToggle.addEventListener("click", () => {
  const isOpen = navLinks.classList.toggle("is-open")

  menuToggle.setAttribute("aria-expanded", String(isOpen))
})

navLinks.addEventListener("click", (event) => {
  // @ts-expect-error masih malas
  if (event.target.closest("a")) {
    navLinks.classList.remove("is-open")
    menuToggle.setAttribute("aria-expanded", "false")
  }
})

document.addEventListener("click", (event) => {
  // @ts-expect-error masih malas
  if (!event.target.closest(".site-header")) {
    navLinks.classList.remove("is-open")
    menuToggle.setAttribute("aria-expanded", "false")
  }
})

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    navLinks.classList.remove("is-open")
    menuToggle.setAttribute("aria-expanded", "false")
    menuToggle.focus()
  }
})

function initCatalogFilters(): void {
  const filterButtons = document.querySelectorAll<HTMLButtonElement>(".filter-chip[data-filter]")
  const cards = document.querySelectorAll<HTMLElement>(".explore-item[data-category]")
  if (!filterButtons.length || !cards.length) return

  filterButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const selected = btn.dataset.filter ?? "all"

      filterButtons.forEach((other) => {
        const active = other === btn
        other.classList.toggle("is-active", active)
        other.setAttribute("aria-pressed", String(active))
      })

      cards.forEach((card) => {
        const categories = (card.dataset.category ?? "").split(/\s+/)
        const visible = selected === "all" || categories.includes(selected)
        card.classList.toggle("is-hidden", !visible)
      })
    })
  })
}

document.addEventListener("DOMContentLoaded", () => {
  initCatalogFilters()
})
