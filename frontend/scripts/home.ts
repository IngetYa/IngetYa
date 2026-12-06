import "webfont-awesome-pro/css/fontawesome.css"
import "webfont-awesome-pro/css/brands.css"
import "webfont-awesome-pro/css/solid.css"
import "webfont-awesome-pro/css/jelly-duo-regular.css"
import "webfont-awesome-pro/css/duotone-regular.css"
import "@/scss/home.scss"
import { futor, qutor } from "./core/kel"
import { HomeCatalog } from "./Pages/Home/Catalog"

const appRoot = document.body

const menuToggle = document.getElementById("menuToggle")!
const navScrolls = document.querySelectorAll<HTMLAnchorElement>(".btn-nav")
const navLinks = document.getElementById("navLinks")!

function scrollSection(btn: HTMLAnchorElement): void {
  const sectHash = btn.getAttribute("href") || ""
  const sectId = sectHash.replace("#", "")

  const sect = qutor(`#${sectId}`, appRoot)

  if (sect) sect.scrollIntoView({ behavior: "smooth", block: "start", inline: "start" })
}

function navOnPageScroll(btn: HTMLAnchorElement): void {
  btn.onclick = (e) => {
    navLinks.classList.remove("is-open")
    menuToggle.setAttribute("aria-expanded", "false")

    if (!btn.classList.contains("nav-scroll")) return

    e.preventDefault()

    scrollSection(btn)
  }
}

navScrolls.forEach((btn) => navOnPageScroll(btn))

menuToggle.onclick = () => {
  const isOpen = navLinks.classList.toggle("is-open")

  menuToggle.setAttribute("aria-expanded", String(isOpen))
}

document.addEventListener("click", (event) => {
  const target = event.target

  if (target instanceof Element === false) return

  if (!target.closest(".site-header")) {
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

function setScrollables(): void {
  const scrollables = appRoot.querySelectorAll<HTMLAnchorElement>(".x-scroll")

  scrollables.forEach((a) => {
    a.onclick = (e) => {
      e.preventDefault()
      scrollSection(a)
    }
  })
}

setScrollables()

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

function startCatalog(): void {
  const listField = futor(".catalog-grid", appRoot, "div")
  const filterField = futor(".catalog-filters", appRoot, "div")

  const catalog = new HomeCatalog({ listField, filterField })
  catalog.init()
}

document.addEventListener("DOMContentLoaded", () => {
  initCatalogFilters()

  startCatalog()
})
