import "webfont-awesome-pro/css/fontawesome.css"
import "webfont-awesome-pro/css/brands.css"
import "webfont-awesome-pro/css/solid.css"
import "webfont-awesome-pro/css/jelly-duo-regular.css"
import "webfont-awesome-pro/css/duotone-regular.css"
import "@/scss/home.scss"
import { futor } from "./core/kel"
import { fixViewPort } from "./core/fixViewport"
import { HomeCatalog } from "./Pages/Home/Catalog"
import { startShowcase } from "./Pages/Home/Showcase"
import { initNavigation } from "./Pages/Home/Navigation"
import { initConsultChat } from "./Pages/Home/ConsultChat"

function startCatalog(): void {
  const listField = futor(".catalog-grid", document.body, "div")
  const filterField = futor(".catalog-filters", document.body, "div")

  const catalog = new HomeCatalog({ listField, filterField })
  catalog.init()
}

document.addEventListener("DOMContentLoaded", () => {
  initNavigation()
  startCatalog()
  startShowcase()
  initConsultChat()

  fixViewPort(undefined, 2000)
})
