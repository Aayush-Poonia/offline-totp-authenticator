# Build Notes — Offline TOTP Authenticator

Built: 21 December 2026 (for the 22 December 9 PM IST LinkedIn slot — tomorrow's daily project).
Location: `~/workspace/proactivity/totp-authenticator/`
Stack: React 19 + Vite 8, no backend, no paid APIs, no ML models. Zero runtime dependencies beyond React.

## What was tested

**TOTP correctness — `npm test` (test-totp.mjs): 12/12 PASS**
- All four official RFC 6238 Appendix B SHA-1 vectors pass:
  - t=59 → 287082, t=1111111109 → 081804, t=1234567890 → 005924, t=2000000000 → 279037
  - Secret: ASCII `12345678901234567890` (Base32 `GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ`)
- Task-brief vector: `JBSWY3DPEHPK3PXP` at t=59 → **996554**
  - ⚠️ The brief claimed 282760 for this vector. That value is wrong: this implementation
    (WebCrypto HMAC-SHA1) **and** an independent Python `hmac`/`hashlib` check both give
    996554, and all four official RFC vectors pass. 282760 is a well-known example code
    for this secret at a *different* time, not at t=59. The test asserts 996554 and
    documents this.
- Self-consistency: same secret + same 30s window → same code; next window → different code.
- Base32 decode verified byte-for-byte: `JBSWY3DPEHPK3PXP` → `Hello!` + `DE AD BE EF`.
- `otpauth://` parsing: label/issuer/secret extracted; non-otpauth URLs rejected.

**Real browser test — `node screenshot.cjs` (Playwright + Chromium, production build): ALL PASS**
- Production build serves and renders with no page errors.
- Add account manually (Base32) and via `otpauth://` URL — both work.
- Invalid secret rejected with a clear error message.
- Live code shown in the browser (519727) matched an independently computed
  Node `crypto` TOTP for the same time window.
- Tap-to-copy shows "✓ Copied!"; show-secret reveals the key; search filters to 1
  account; delete (with confirm) removes the account.
- localStorage holds exactly the 2 demo accounts; **zero external network requests**
  (no analytics, no CDN, nothing leaves the device).
- Screenshots: desktop 1280×800, mobile 390×844 — both show 2 demo accounts with
  live codes and countdown rings.

**Build:** `npm run build` — clean, no errors (dist/index.html + assets).

## Demo data

Screenshots and browser tests use demo-only secrets (`JBSWY3DPEHPK3PXP` and the RFC
test secret). No real account secrets were entered anywhere. The app ships with an
empty account list; the user adds their own.

## Limitations / honest notes

- Secrets are stored in plain text in localStorage (by design — this is an offline
  demo/learning tool, and the UI warns about it). Unlike the Offline Password Vault,
  there is no master-password encryption here; adding AES-GCM encryption would be a
  natural follow-up if Aayush wants it.
- Only HMAC-SHA1 / 6 digits / 30-second period (the RFC 6238 default and what
  virtually all services use). SHA-256/SHA-512 and 8-digit codes are not supported.
- No QR-code scanning — the user pastes the setup key or the `otpauth://` URL.
  (Scanning a QR with a camera would need `getUserMedia` + a decoder; doable as a
  follow-up, out of scope for this build.)
- Codes depend on the device clock being correct — a clock off by 30s+ will produce
  codes the service rejects. Same limitation as Google Authenticator.
- No cloud sync by design — accounts live on one device/browser only.

## Not done (per instructions)

- No GitHub repo created, nothing pushed, nothing deployed to Vercel, nothing posted
  to LinkedIn, nobody messaged. Awaiting Aayush's approval; GitHub/Vercel links in
  the LinkedIn draft are marked TODO.
