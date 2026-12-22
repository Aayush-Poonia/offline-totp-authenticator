# LinkedIn Post Draft — DRAFT (not posted)

> Status: DRAFT — awaiting Aayush's approval. Do not post without approval.
> Live links filled in on 22 Dec 2026 after GitHub push and Vercel deploy.

---

Your 2FA codes live in an app that can read them, sync them, and phone home whenever it wants.

I didn't love that trade-off, so I built my own authenticator — one that never sends anything anywhere.

🔐 Offline TOTP Authenticator — a client-side 2FA code generator (React + Vite)

What it does:
→ Add accounts manually with a Base32 setup key, or paste an otpauth:// URL straight from a QR code
→ Generates real RFC 6238 TOTP codes — HMAC-SHA1 via WebCrypto, 30-second window, 6 digits — verified against the official RFC test vectors
→ Live countdown ring on every code, auto-refresh when the window rolls over
→ Tap any code to copy it, search your accounts, show/hide secrets, delete with confirm
→ Everything lives in localStorage only. No backend, no account, no analytics, no sync

The catch, stated honestly in the app itself: your secrets are stored on that one device. Clear your browser data and they're gone — so keep your original setup keys safe.

Why I built it: 2FA is the single highest-leverage security habit, but most authenticator apps are black boxes. I wanted to see exactly how a TOTP code is made — Base32 decode, HMAC, dynamic truncation — and prove it against the RFC vectors instead of trusting a library blindly.

Try it live: https://offline-totp-authenticator.vercel.app
Source code: https://github.com/Aayush-Poonia/offline-totp-authenticator

#WebDevelopment #CyberSecurity #2FA #TOTP #React #JavaScript #OpenSource #BuildInPublic #WebCrypto #Privacy
