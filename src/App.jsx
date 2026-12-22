import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { generateTOTP, isValidSecret, parseOtpauthUrl } from './totp.js'

const STORAGE_KEY = 'offline-totp-authenticator:v1'
const PERIOD = 30

function loadAccounts() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter((a) => a && a.secret && isValidSecret(a.secret)) : []
  } catch {
    return []
  }
}

function uid() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

function formatSecret(secret) {
  return secret.replace(/(.{4})/g, '$1 ').trim()
}

function CountdownRing({ remaining }) {
  const r = 15.5
  const c = 2 * Math.PI * r
  const frac = remaining / PERIOD
  const urgent = remaining <= 5
  return (
    <svg className={`ring ${urgent ? 'urgent' : ''}`} width="40" height="40" viewBox="0 0 40 40" aria-label={`${remaining} seconds left`}>
      <circle cx="20" cy="20" r={r} className="ring-bg" />
      <circle
        cx="20" cy="20" r={r} className="ring-fg"
        strokeDasharray={c}
        strokeDashoffset={c * (1 - frac)}
      />
      <text x="20" y="24" textAnchor="middle" className="ring-text">{remaining}</text>
    </svg>
  )
}

export default function App() {
  const [accounts, setAccounts] = useState(loadAccounts)
  const [codes, setCodes] = useState({}) // id -> { code, remaining }
  const [now, setNow] = useState(Date.now())
  const [query, setQuery] = useState('')
  const [showSecrets, setShowSecrets] = useState({})
  const [copiedId, setCopiedId] = useState(null)
  const [confirmDeleteId, setConfirmDeleteId] = useState(null)
  const [tab, setTab] = useState('manual') // 'manual' | 'otpauth'
  const [name, setName] = useState('')
  const [issuer, setIssuer] = useState('')
  const [secret, setSecret] = useState('')
  const [otpauth, setOtpauth] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const copyTimer = useRef(null)

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(accounts))
  }, [accounts])

  // Tick once a second; regenerate codes when the 30s window rolls over.
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])

  useEffect(() => {
    let cancelled = false
    const refresh = async () => {
      const next = {}
      for (const acc of accounts) {
        try {
          next[acc.id] = await generateTOTP(acc.secret, { timeMs: now })
        } catch {
          next[acc.id] = { code: '------', remaining: PERIOD - (Math.floor(now / 1000) % PERIOD) }
        }
      }
      if (!cancelled) setCodes(next)
    }
    refresh()
    return () => { cancelled = true }
  }, [accounts, Math.floor(now / 1000 / PERIOD)]) // eslint-disable-line react-hooks/exhaustive-deps

  const remaining = PERIOD - (Math.floor(now / 1000) % PERIOD)

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return accounts
    return accounts.filter((a) =>
      a.name.toLowerCase().includes(q) || (a.issuer || '').toLowerCase().includes(q),
    )
  }, [accounts, query])

  const resetForm = () => {
    setName('')
    setIssuer('')
    setSecret('')
    setOtpauth('')
    setError('')
  }

  const addAccount = useCallback((acc) => {
    setAccounts((prev) => [...prev, { id: uid(), createdAt: Date.now(), ...acc }])
    setNotice(`Added ${acc.name}`)
    resetForm()
    setTimeout(() => setNotice(''), 3000)
  }, [])

  const handleManualSubmit = (e) => {
    e.preventDefault()
    const cleanSecret = secret.trim().replace(/[\s-]/g, '').toUpperCase()
    if (!name.trim()) return setError('Give the account a name, e.g. GitHub.')
    if (!isValidSecret(cleanSecret)) {
      return setError('That secret is not valid Base32 — it should only use letters A–Z and digits 2–7.')
    }
    addAccount({ name: name.trim(), issuer: issuer.trim(), secret: cleanSecret })
  }

  const handleOtpauthSubmit = (e) => {
    e.preventDefault()
    try {
      const parsed = parseOtpauthUrl(otpauth)
      addAccount({ name: parsed.label, issuer: parsed.issuer, secret: parsed.secret })
    } catch (err) {
      setError(err.message)
    }
  }

  const copyCode = async (acc) => {
    const entry = codes[acc.id]
    if (!entry || entry.code.includes('-')) return
    try {
      await navigator.clipboard.writeText(entry.code)
    } catch {
      // clipboard API unavailable (e.g. non-secure context) — fall back to selection
      const ta = document.createElement('textarea')
      ta.value = entry.code
      document.body.appendChild(ta)
      ta.select()
      document.execCommand('copy')
      ta.remove()
    }
    setCopiedId(acc.id)
    clearTimeout(copyTimer.current)
    copyTimer.current = setTimeout(() => setCopiedId(null), 1500)
  }

  const deleteAccount = (id) => {
    setAccounts((prev) => prev.filter((a) => a.id !== id))
    setConfirmDeleteId(null)
  }

  return (
    <div className="page">
      <header className="hero">
        <div className="hero-inner">
          <div className="badge">🔐 100% offline · no account · no server</div>
          <h1>Offline TOTP Authenticator</h1>
          <p className="subtitle">
            Your 2FA codes, generated in this browser with WebCrypto. Nothing is ever sent
            anywhere — your secrets live only in this device's local storage.
          </p>
          <div className="global-bar" aria-label="Time until codes refresh">
            <div className="global-bar-fill" style={{ width: `${(remaining / PERIOD) * 100}%` }} />
            <span>Codes refresh in {remaining}s</span>
          </div>
        </div>
      </header>

      <main className="container">
        <div className="warning" role="note">
          <strong>⚠️ Secrets stay on this device.</strong> Accounts are stored in this
          browser's localStorage only. If you clear browser data or switch devices, they are
          gone — keep your original setup keys / QR codes somewhere safe. This app never
          uploads anything.
        </div>

        <section className="card add-card">
          <h2>Add an account</h2>
          <div className="tabs" role="tablist">
            <button role="tab" aria-selected={tab === 'manual'} className={tab === 'manual' ? 'active' : ''} onClick={() => { setTab('manual'); setError('') }}>
              ✏️ Manual entry
            </button>
            <button role="tab" aria-selected={tab === 'otpauth'} className={tab === 'otpauth' ? 'active' : ''} onClick={() => { setTab('otpauth'); setError('') }}>
              🔗 Paste otpauth:// URL
            </button>
          </div>

          {tab === 'manual' ? (
            <form onSubmit={handleManualSubmit} className="form">
              <label>
                Account name
                <input value={name} onChange={(e) => setName(e.target.value)} placeholder="GitHub — aayushpoonia10" autoComplete="off" />
              </label>
              <label>
                Issuer / service <span className="optional">(optional)</span>
                <input value={issuer} onChange={(e) => setIssuer(e.target.value)} placeholder="GitHub" autoComplete="off" />
              </label>
              <label>
                Secret key (Base32)
                <input value={secret} onChange={(e) => setSecret(e.target.value)} placeholder="JBSW Y3DP EHPK 3PXP" autoComplete="off" spellCheck={false} className="mono" />
              </label>
              <p className="hint">Find it in the service's 2FA setup under “can't scan the QR code? Enter the setup key manually”.</p>
              <button type="submit" className="btn-primary">＋ Add account</button>
            </form>
          ) : (
            <form onSubmit={handleOtpauthSubmit} className="form">
              <label>
                otpauth:// URL
                <textarea
                  value={otpauth}
                  onChange={(e) => setOtpauth(e.target.value)}
                  placeholder="otpauth://totp/GitHub:aayushpoonia10?secret=JBSWY3DPEHPK3PXP&issuer=GitHub"
                  rows={3}
                  spellCheck={false}
                  className="mono"
                />
              </label>
              <p className="hint">Paste the URL behind a 2FA QR code — most authenticator apps and password managers can share it. Name, issuer and secret are filled in automatically.</p>
              <button type="submit" className="btn-primary">＋ Add from URL</button>
            </form>
          )}
          {error && <p className="error" role="alert">{error}</p>}
          {notice && <p className="notice" role="status">{notice}</p>}
        </section>

        <section className="accounts">
          <div className="accounts-head">
            <h2>Your accounts <span className="count">{accounts.length}</span></h2>
            <input
              className="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="🔍 Search accounts…"
              aria-label="Search accounts"
              autoComplete="off"
            />
          </div>

          {accounts.length === 0 ? (
            <div className="empty">
              <div className="empty-icon">🔑</div>
              <p><strong>No accounts yet.</strong></p>
              <p>Add your first account above — paste the setup key from any site's 2FA settings and your 6-digit codes will appear here, refreshing every 30 seconds.</p>
            </div>
          ) : filtered.length === 0 ? (
            <div className="empty"><p>No accounts match “{query}”.</p></div>
          ) : (
            <ul className="account-list">
              {filtered.map((acc) => {
                const entry = codes[acc.id] || { code: '······', remaining }
                const code = entry.code
                return (
                  <li key={acc.id} className="account">
                    <button
                      className="code-block"
                      onClick={() => copyCode(acc)}
                      title="Tap to copy code"
                      aria-label={`Copy code for ${acc.name}`}
                    >
                      <span className="acc-name">{acc.name}</span>
                      {acc.issuer && <span className="acc-issuer">{acc.issuer}</span>}
                      <span className="code mono">{code.slice(0, 3)} {code.slice(3)}</span>
                      <span className="copy-hint">{copiedId === acc.id ? '✓ Copied!' : 'tap to copy'}</span>
                    </button>
                    <div className="acc-side">
                      <CountdownRing remaining={entry.remaining} />
                      <div className="acc-actions">
                        <button
                          className="icon-btn"
                          onClick={() => setShowSecrets((s) => ({ ...s, [acc.id]: !s[acc.id] }))}
                          aria-label={showSecrets[acc.id] ? 'Hide secret' : 'Show secret'}
                          title={showSecrets[acc.id] ? 'Hide secret' : 'Show secret'}
                        >
                          {showSecrets[acc.id] ? '🙈' : '👁️'}
                        </button>
                        {confirmDeleteId === acc.id ? (
                          <span className="delete-confirm">
                            <button className="btn-danger" onClick={() => deleteAccount(acc.id)}>Delete?</button>
                            <button className="btn-ghost" onClick={() => setConfirmDeleteId(null)}>Keep</button>
                          </span>
                        ) : (
                          <button className="icon-btn danger" onClick={() => setConfirmDeleteId(acc.id)} aria-label={`Delete ${acc.name}`} title="Delete account">🗑️</button>
                        )}
                      </div>
                    </div>
                    {showSecrets[acc.id] && (
                      <p className="secret-line mono">Secret: {formatSecret(acc.secret)}</p>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        <section className="how">
          <h2>How it works</h2>
          <ol>
            <li><strong>RFC 6238 TOTP.</strong> Each code is HMAC-SHA1 of the 30-second time counter, computed with WebCrypto in your browser.</li>
            <li><strong>Base32 secrets.</strong> The setup key from any service is decoded locally — the same format Google Authenticator and Authy use.</li>
            <li><strong>Nothing leaves the device.</strong> No backend, no analytics, no sync. Accounts live only in localStorage until you delete them.</li>
          </ol>
        </section>

        <footer className="footer">
          Free forever · No sign-up · No server · Works offline once loaded · Built with React + Vite
        </footer>
      </main>
    </div>
  )
}
