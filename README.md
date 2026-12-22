# Offline TOTP Authenticator

A free, client-side 2FA code generator. React + Vite, no backend, no account, no
analytics. Codes are generated in your browser with WebCrypto (RFC 6238 TOTP,
HMAC-SHA1, 30-second window, 6 digits) and accounts are stored in localStorage only.

## Features

- Add accounts manually (name + Base32 secret) or by pasting an `otpauth://` URL
- Correct TOTP codes per RFC 6238, verified against the official test vectors
- Countdown ring on every code + global refresh bar, auto-refresh every 30s
- Tap/click any code to copy it, search/filter accounts, show/hide secrets,
  delete with confirmation
- Clear in-app warning: secrets live only on this device — keep your setup keys safe

## Run it

```bash
npm install
npm run dev      # dev server
npm run build    # production build
npm test         # RFC 6238 vector tests (12 checks)
node screenshot.cjs  # full browser test + screenshots (Playwright)
```

## Files

- `src/totp.js` — Base32 decode, TOTP generation, otpauth:// parsing (pure functions)
- `src/App.jsx` — the UI
- `test-totp.mjs` — RFC 6238 test vectors
- `screenshot.cjs` — end-to-end browser test + screenshots
- `LINKEDIN_POST_DRAFT.md` — LinkedIn post draft (DRAFT, not posted)
- `BUILD_NOTES.md` — what was tested and known limitations
