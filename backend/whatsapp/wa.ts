import shared from "#lib/shared"
import { WhatsAppClient } from "./WhatsAppClient"

const wa = new WhatsAppClient({
  phoneNumber: shared.waConfig.phone_number,
  sessionDir: "./waweb/.wwebjs_auth",
  cacheDir: "./waweb/.wwebjs_cache",
  clientId: shared.waConfig.client_id
})

export default wa
