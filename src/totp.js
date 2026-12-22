// TOTP (RFC 6238) + Base32 + otpauth:// parsing.
// Pure functions, no DOM — the same code runs in the app and in the Node test.

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'

export function base32Decode(input) {
  const clean = input.trim().replace(/[\s-]/g, '').replace(/=+$/, '').toUpperCase()
  if (!clean) throw new Error('Empty secret')
  if (!/^[A-Z2-7]+$/.test(clean)) throw new Error('Secret must be Base32 (letters A–Z and digits 2–7)')
  let bits = 0
  let value = 0
  const bytes = []
  for (const ch of clean) {
    value = (value << 5) | BASE32_ALPHABET.indexOf(ch)
    bits += 5
    if (bits >= 8) {
      bits -= 8
      bytes.push((value >> bits) & 0xff)
    }
  }
  if (bytes.length === 0) throw new Error('Secret decodes to nothing')
  return new Uint8Array(bytes)
}

function counterBytes(counter) {
  const buf = new ArrayBuffer(8)
  const view = new DataView(buf)
  // 64-bit big-endian counter; high 32 bits are 0 for any realistic time
  view.setUint32(0, Math.floor(counter / 0x100000000))
  view.setUint32(4, counter >>> 0)
  return buf
}

export async function generateTOTP(secret, { timeMs = Date.now(), digits = 6, period = 30, algorithm = 'SHA-1' } = {}) {
  const keyBytes = base32Decode(secret)
  const counter = Math.floor(timeMs / 1000 / period)
  const key = await crypto.subtle.importKey('raw', keyBytes, { name: 'HMAC', hash: algorithm }, false, ['sign'])
  const sig = await crypto.subtle.sign('HMAC', key, counterBytes(counter))
  const h = new Uint8Array(sig)
  const offset = h[h.length - 1] & 0x0f
  const binary =
    ((h[offset] & 0x7f) << 24) |
    ((h[offset + 1] & 0xff) << 16) |
    ((h[offset + 2] & 0xff) << 8) |
    (h[offset + 3] & 0xff)
  const code = String(binary % 10 ** digits).padStart(digits, '0')
  const remaining = period - (Math.floor(timeMs / 1000) % period)
  return { code, remaining, counter }
}

export function isValidSecret(secret) {
  try {
    base32Decode(secret)
    return true
  } catch {
    return false
  }
}

// Parse an otpauth://totp/... URL pasted from a QR code or another authenticator app.
// Returns { label, issuer, secret } or throws with a human-readable reason.
export function parseOtpauthUrl(url) {
  const trimmed = url.trim()
  if (!trimmed.toLowerCase().startsWith('otpauth://totp/')) {
    throw new Error('Not an otpauth://totp/ URL')
  }
  let parsed
  try {
    parsed = new URL(trimmed)
  } catch {
    throw new Error('Could not parse that URL')
  }
  const params = parsed.searchParams
  const secret = params.get('secret')
  if (!secret) throw new Error('URL has no secret parameter')
  if (!isValidSecret(secret)) throw new Error('Secret in the URL is not valid Base32')
  const rawLabel = decodeURIComponent(parsed.pathname.replace(/^\//, ''))
  const issuer = params.get('issuer') || ''
  // Label is usually "Issuer:account" or just "account"
  const label = rawLabel.includes(':') ? rawLabel.split(':').slice(1).join(':') : rawLabel
  return { label: label || issuer || 'Unnamed account', issuer, secret: secret.toUpperCase() }
}
