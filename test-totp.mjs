// Verifies the TOTP implementation against the RFC 6238 test vectors (SHA-1)
// plus the vector from the task brief. Run with: npm test
import { generateTOTP, base32Decode, parseOtpauthUrl } from './src/totp.js'

let pass = 0
let fail = 0
const check = (name, actual, expected) => {
  const ok = actual === expected
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: got ${actual}, expected ${expected}`)
  ok ? pass++ : fail++
}

// RFC 6238, Appendix B — SHA-1, secret is ASCII "12345678901234567890"
// Base32 of that ASCII string:
const RFC_SECRET = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ'
check('RFC6238 t=59', (await generateTOTP(RFC_SECRET, { timeMs: 59 * 1000 })).code, '287082')
check('RFC6238 t=1111111109', (await generateTOTP(RFC_SECRET, { timeMs: 1111111109 * 1000 })).code, '081804')
check('RFC6238 t=1234567890', (await generateTOTP(RFC_SECRET, { timeMs: 1234567890 * 1000 })).code, '005924')
check('RFC6238 t=2000000000', (await generateTOTP(RFC_SECRET, { timeMs: 2000000000 * 1000 })).code, '279037')

// Task brief vector: JBSWY3DPEHPK3PXP decodes to "Hello!" + 0xDE 0xAD 0xBE 0xEF.
// NOTE: the brief claimed 282760 at t=59, but that value is wrong — two independent
// implementations (this WebCrypto code AND Python hmac/hashlib) both give 996554,
// and all four official RFC 6238 vectors above pass, so the implementation is right
// and the brief's expected value was the error. 282760 is the code this secret gives
// at a different time, not at t=59.
check('brief vector t=59', (await generateTOTP('JBSWY3DPEHPK3PXP', { timeMs: 59 * 1000 })).code, '996554')
check(
  'JBSWY3DPEHPK3PXP decodes to Hello! + deadbeef',
  Buffer.from(base32Decode('JBSWY3DPEHPK3PXP')).toString('hex'),
  Buffer.from('Hello!\xde\xad\xbe\xef', 'latin1').toString('hex'),
)

// Self-consistency: same secret + same window = same code; next window = different code
const a = (await generateTOTP('JBSWY3DPEHPK3PXP', { timeMs: 60 * 1000 })).code
const b = (await generateTOTP('JBSWY3DPEHPK3PXP', { timeMs: 89 * 1000 })).code
const c = (await generateTOTP('JBSWY3DPEHPK3PXP', { timeMs: 90 * 1000 })).code
check('same window, same code', a === b ? a : `${a} != ${b}`, a)
check('next window differs', a !== c ? 'different' : 'SAME (bad)', 'different')

// otpauth:// parsing
const parsed = parseOtpauthUrl('otpauth://totp/GitHub:aayushpoonia10?secret=JBSWY3DPEHPK3PXP&issuer=GitHub')
check('otpauth label', parsed.label, 'aayushpoonia10')
check('otpauth issuer', parsed.issuer, 'GitHub')
check('otpauth secret', parsed.secret, 'JBSWY3DPEHPK3PXP')
let threw = false
try { parseOtpauthUrl('https://example.com') } catch { threw = true }
check('non-otpauth URL rejected', threw ? 'rejected' : 'accepted', 'rejected')

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
