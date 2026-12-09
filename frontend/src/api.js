const BASE = import.meta.env.VITE_API_URL || ''

export const getToken = () => localStorage.getItem('nm_token')

// body can be a plain object (sent as JSON) or FormData (image uploads)
export async function api(path, { method = 'GET', body, params } = {}) {
  const qs = params ? '?' + new URLSearchParams(Object.entries(params).filter(([, v]) => v !== '' && v != null)) : ''
  const isForm = typeof FormData !== 'undefined' && body instanceof FormData
  const res = await fetch(`${BASE}/api${path}${qs}`, {
    method,
    headers: { ...(!isForm && { 'Content-Type': 'application/json' }), ...(getToken() && { Authorization: `Bearer ${getToken()}` }) },
    body: body ? (isForm ? body : JSON.stringify(body)) : undefined,
  })
  if (res.status === 401 && !path.includes('login')) {
    localStorage.removeItem('nm_token')
    window.location.href = '/'
    throw new Error('Session expired')
  }
  const data = res.status === 204 ? null : await res.json().catch(() => ({}))
  if (!res.ok) { const e = new Error(errText(data)); e.data = data; e.status = res.status; throw e }
  return data
}

// DRF errors come as {field: ["msg"]} or {detail: "msg"}
function errText(d) {
  if (!d) return 'Something went wrong.'
  if (d.detail) return d.detail
  return Object.values(d).flat().join(' ') || 'Something went wrong.'
}

export const mediaUrl = (u) => (u && u.startsWith('http') ? u.replace(/^https?:\/\/[^/]+/, BASE) : u)

export const inr = (n) => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })
export const inrFull = (n) => '₹' + Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
// shows 46 as ₹46 and 46.5 as ₹46.50 (prices on shelves and bills)
export const inrP = (n) => { const v = Number(n || 0); return Number.isInteger(v) ? inr(v) : inrFull(v) }

export const UNITS = [['kg', 'kg (weight)'], ['l', 'litre (liquid)'], ['piece', 'piece / packet']]
export const unitName = (u) => ({ kg: 'kg', l: 'litre', piece: 'piece' })[u] || u || 'piece'
export const perUnit = (u) => ({ kg: 'kg', l: 'L', piece: 'pc' })[u] || u

const plain = (n) => String(Number(Number(n).toFixed(3)))
// 0.1 l -> "100 ml", 2 kg -> "2 kg", 4 piece -> "4 pcs"
export function fmtQty(q, unit) {
  const n = Number(q || 0)
  if (unit === 'piece') return `${plain(n)} ${n === 1 ? 'pc' : 'pcs'}`
  if (n > 0 && n < 1) return `${plain(n * 1000)} ${unit === 'kg' ? 'g' : 'ml'}`
  return `${plain(n)} ${unit === 'kg' ? 'kg' : 'L'}`
}

const PAY = { cod: 'Cash on delivery', cash: 'Cash', upi: 'UPI', card: 'Card' }
export const payName = (m) => PAY[m] || m || '—'
export const ROLE_LABEL = { cashier: 'Cashier', delivery: 'Online delivery' }

export const fmtDate = (d) => (d ? new Date(d + (String(d).length === 10 ? 'T00:00:00' : '')).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—')
export const dayKey = (d) => d.toISOString().slice(0, 10)
export const addDays = (iso, n) => { const d = new Date(iso + 'T00:00:00'); d.setDate(d.getDate() + n); return dayKey(new Date(d.getTime() - d.getTimezoneOffset() * 60000)) }
export const todayISO = () => { const d = new Date(); return dayKey(new Date(d.getTime() - d.getTimezoneOffset() * 60000)) }
