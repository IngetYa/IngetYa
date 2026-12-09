import "webfont-awesome-pro/css/fontawesome.css"
import "webfont-awesome-pro/css/solid.css"
import "webfont-awesome-pro/css/jelly-duo-regular.css"
import "@/scss/portal.scss"
import "@/scss/lib/_iform.scss"
import { startPortalApp } from "./Pages/Portal/PortalStart"
import { fixViewPort } from "./core/fixViewport"

window.addEventListener("DOMContentLoaded", () => {
  startPortalApp()

  fixViewPort(undefined, 2000)
})
