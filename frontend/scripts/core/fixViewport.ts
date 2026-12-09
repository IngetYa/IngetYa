import waittime from "@/lib/waittime"

export async function fixViewPort(id: string = "meta-viewport", ms: number = 1000): Promise<void> {
  const metaViewport = document.getElementById(id) as HTMLMetaElement

  if (metaViewport) {
    await waittime(ms)
    metaViewport.content = "width=device-width, initial-scale=1.0, viewport-fit=cover, interactive-widget=resizes-content"
  }
}
