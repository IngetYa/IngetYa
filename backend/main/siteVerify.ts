import cfg from "#cfg"

const challenge_url = "https://challenges.cloudflare.com/turnstile/v0/siteverify"

export async function validateTurnstile(token: string): Promise<boolean> {
  try {
    const response = await fetch(challenge_url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json"
      },
      body: JSON.stringify({
        secret: cfg.TURNSTILE_SECRET_KEY,
        response: token
      })
    })

    const result = await response.json()

    if (!result.success) return false

    return true
  } catch (error) {
    console.error("Turnstile validation error:", error)
    return false
  }
}
