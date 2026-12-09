import { useEffect, useState } from 'react'
import { AnimatePresence, animate, motion } from 'framer-motion'
import { X } from 'lucide-react'
import { mediaUrl } from '../api'

export function PageHead({ title, sub, children }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3 mb-6">
      <div>
        <h1 className="text-2xl font-semibold">{title}</h1>
        {sub && <p className="text-sm text-slate-400 mt-1">{sub}</p>}
      </div>
      <div className="flex gap-2 flex-wrap">{children}</div>
    </div>
  )
}

export function CountUp({ value, prefix = '' }) {
  const [v, setV] = useState(0)
  useEffect(() => {
    const c = animate(0, Number(value) || 0, { duration: 0.9, ease: 'easeOut', onUpdate: (x) => setV(Math.round(x)) })
    return () => c.stop()
  }, [value])
  return <>{prefix}{v.toLocaleString('en-IN')}</>
}

export function Modal({ open, onClose, title, children, wide }) {
  useEffect(() => {
    const h = (e) => e.key === 'Escape' && onClose()
    if (open) window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [open, onClose])
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 grid place-items-center p-4 bg-black/70" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
          <motion.div role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}
            className={`glass bg-ink-900/95 w-full ${wide ? 'max-w-2xl' : 'max-w-md'} p-6 max-h-[90vh] overflow-y-auto !p-4 sm:!p-6`}
            initial={{ y: 24, scale: 0.97 }} animate={{ y: 0, scale: 1 }} exit={{ y: 12, opacity: 0 }}>
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-semibold">{title}</h2>
              <button onClick={onClose} aria-label="Close" className="text-slate-400 hover:text-white"><X size={18} /></button>
            </div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

const tone = {
  pending: 'bg-amber-400/10 text-amber-300 border-amber-400/30',
  confirmed: 'bg-sky-400/10 text-sky-300 border-sky-400/30',
  packed: 'bg-pink-400/10 text-pink-300 border-pink-400/30',
  out_for_delivery: 'bg-orange-400/10 text-orange-300 border-orange-400/30',
  delivered: 'bg-neon/10 text-neon border-neon/30',
  cancelled: 'bg-red-500/10 text-red-300 border-red-500/30',
  online: 'bg-violet-400/10 text-violet-300 border-violet-400/30',
  pos: 'bg-neon/10 text-neon border-neon/30',
}
export const Badge = ({ kind, children }) => (
  <span className={`inline-block rounded-full border px-2.5 py-0.5 text-xs ${tone[kind] || 'border-white/10 text-slate-300'}`}>{children ?? kind.replaceAll('_', ' ')}</span>
)

export const Empty = ({ children }) => <p className="text-center text-sm text-slate-500 py-10">{children}</p>
export const ErrorNote = ({ msg }) => msg ? <p role="alert" className="text-sm text-red-300 bg-red-500/10 border border-red-500/20 rounded-xl px-3 py-2 mb-3">{msg}</p> : null

export function useFetch(fn, deps = []) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [tick, setTick] = useState(0)
  useEffect(() => {
    let live = true
    setLoading(true)
    fn().then((d) => live && (setData(d), setError(''))).catch((e) => live && setError(e.message)).finally(() => live && setLoading(false))
    return () => { live = false }
    // eslint-disable-next-line
  }, [...deps, tick])
  return { data, error, loading, reload: () => setTick((t) => t + 1) }
}

// ---- product image with an emoji fallback (used when no photo is uploaded) ----
const TINTS = ['from-amber-100 to-orange-50', 'from-emerald-100 to-lime-50', 'from-sky-100 to-cyan-50', 'from-rose-100 to-pink-50', 'from-violet-100 to-fuchsia-50']
export function ProductImg({ src, emoji, name = '', className = '', textSize = 'text-5xl' }) {
  const [bad, setBad] = useState(false)
  const url = src && !bad ? mediaUrl(src) : null
  return url
    ? <img src={url} alt={name} loading="lazy" onError={() => setBad(true)} className={`object-cover ${className}`} />
    : <div aria-hidden className={`grid place-items-center bg-gradient-to-br ${TINTS[(name.length || 0) % TINTS.length]} ${textSize} ${className}`}>{emoji || '🛒'}</div>
}

// ---- quantity box that lets staff type grams / millilitres but stores kg / litres ----
export function UnitQty({ unit, value, onChange, id, placeholder, required }) {
  const small = unit === 'kg' ? 'g' : unit === 'l' ? 'ml' : null
  const [sub, setSub] = useState(() => !!small && !(Number(value) >= 1))
  const factor = small && sub ? 1000 : 1
  const shown = value === '' || value == null ? '' : String(Number((Number(value) * factor).toFixed(3)))
  const set = (v) => onChange(v === '' ? '' : String(Number((Number(v) / factor).toFixed(3))))
  return (
    <div className="flex gap-2">
      <input id={id} className="input" type="number" min="0" step="any" required={required} placeholder={placeholder} value={shown} onChange={(e) => set(e.target.value)} />
      {small ? (
        <select className="input !w-24 shrink-0" value={sub ? 's' : 'b'} onChange={(e) => setSub(e.target.value === 's')} aria-label="Unit">
          <option value="s">{small}</option><option value="b">{unit === 'kg' ? 'kg' : 'L'}</option>
        </select>
      ) : <span className="input !w-24 shrink-0 text-slate-400 grid place-items-center">pcs</span>}
    </div>
  )
}

export function ExpiryBadge({ state, days }) {
  if (state === 'expired') return <Badge kind="cancelled">Expired</Badge>
  if (state === 'alert') return <Badge kind="pending">{days === 0 ? 'Expires today' : `${days} day${days === 1 ? '' : 's'} left`}</Badge>
  if (state === 'none') return <Badge kind="x">No expiry set</Badge>
  return <Badge kind="delivered">{days} days left</Badge>
}
