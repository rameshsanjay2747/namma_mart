import { useMemo, useState } from 'react'
import { motion } from 'framer-motion'
<<<<<<< HEAD
import { Search, ShieldCheck, Sparkles, Tag, Timer, Wallet } from 'lucide-react'
=======
import { Search, Sparkles, Tag } from 'lucide-react'
>>>>>>> f241df9a5e14a9258f90a9dc5095e9bb1760d9d7
import { api, inrP } from '../api'
import { Empty, ErrorNote, ProductImg, useFetch } from '../components/ui.jsx'
import ProductSheet, { offText } from './ProductSheet.jsx'
import { AddButton, Stepper } from './Stepper.jsx'
import { useShop } from './ShopLayout.jsx'

// ADD goes straight to the cart only when there is exactly one way to buy it (one pack, or single pieces).
// Anything with packs + loose, or weight to choose, opens the option sheet.
const direct = (p) => p.options.length === 1 && (p.options[0].kind === 'pack' || p.unit === 'piece')

<<<<<<< HEAD
function Card({ p, onOpen, wide, i = 0 }) {
=======
function Card({ p, onOpen, wide }) {
>>>>>>> f241df9a5e14a9258f90a9dc5095e9bb1760d9d7
  const { cart, qtyOf, setQty } = useShop()
  const out = p.status === 'out'
  const def = p.options.find((o) => Number(o.max_qty) > 0) || p.options[0]
  const inCart = cart.items.filter((i) => i.product === p.id).length
  const q = def ? qtyOf(p.id, def.pack) : 0
  return (
<<<<<<< HEAD
    <motion.div layout initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 12) * 0.035, duration: 0.3 }} whileHover={{ y: -4, boxShadow: '0 14px 28px -12px rgba(76,29,149,.28)' }} whileTap={{ scale: 0.985 }}
      className={`scard overflow-hidden flex flex-col ${wide ? 'w-40 shrink-0' : ''} ${out ? 'opacity-90' : ''}`}>
=======
    <motion.div layout className={`scard overflow-hidden flex flex-col ${wide ? 'w-40 shrink-0' : ''} ${out ? 'opacity-90' : ''}`}>
>>>>>>> f241df9a5e14a9258f90a9dc5095e9bb1760d9d7
      <button onClick={() => onOpen(p)} className="relative block text-left" aria-label={`Open ${p.product_name}`}>
        <ProductImg src={p.image} emoji={p.emoji} name={p.product_name} className={`w-full aspect-[5/4] ${out ? 'grayscale' : ''}`} textSize="text-6xl" />
        {def?.off > 0 && !out && <span className="absolute top-2 left-2 text-[11px] font-extrabold text-white bg-emerald-600 rounded-lg px-2 py-0.5 shadow">{offText(def)}</span>}
        {p.status === 'low' && <span className="absolute bottom-2 left-2 text-[11px] font-extrabold text-orange-800 bg-orange-100/95 rounded-full px-2 py-0.5">Only {p.left_text} left</span>}
        {out && <span className="absolute inset-0 grid place-items-center bg-white/60"><span className="text-xs font-extrabold text-slate-700 bg-white border border-slate-200 rounded-full px-3 py-1 shadow-sm">Coming soon</span></span>}
      </button>
      <div className="p-3 pt-2.5 flex flex-col flex-1">
        <p className="font-bold text-[13.5px] leading-snug text-slate-800 line-clamp-2 min-h-[2.5rem]">{p.product_name}</p>
        <p className="text-xs text-slate-400 mt-0.5 truncate">{def ? (def.kind === 'pack' ? def.label : p.unit === 'piece' ? 'Per piece' : `Loose · per ${p.unit === 'kg' ? 'kg' : 'L'}`) : ''}{p.options.length > 1 ? ` · +${p.options.length - 1} more` : ''}</p>
        <div className="mt-auto pt-2 flex items-end justify-between gap-2">
          <div className="leading-tight"><p className="font-extrabold text-slate-900">{def ? inrP(def.price) : ''}</p>{def && def.mrp > def.price && <p className="text-xs text-slate-400 line-through">{inrP(def.mrp)}</p>}</div>
          {out ? <AddButton disabled>Soon</AddButton>
            : direct(p) ? (q > 0 ? <Stepper small label={q} onMinus={() => setQty(p.id, def.pack, q - 1)} onPlus={() => setQty(p.id, def.pack, q + 1)} /> : <AddButton onClick={() => setQty(p.id, def.pack, 1)} />)
              : inCart ? <button onClick={() => onOpen(p)} className="h-9 min-w-[76px] px-3 rounded-xl bg-brand-600 text-white font-extrabold text-sm">{inCart} in cart</button>
                : <AddButton onClick={() => onOpen(p)}>{p.options.length > 1 ? 'OPTIONS' : 'ADD'}</AddButton>}
        </div>
      </div>
    </motion.div>
  )
}

export default function Shop() {
  const { shop } = useShop()
  const [search, setSearch] = useState('')
  const [cat, setCat] = useState('')
  const [open, setOpen] = useState(null)
  const cats = useFetch(() => api('/shop/categories/'))
  const { data, error, loading } = useFetch(() => api('/shop/products/', { params: { search, category: cat } }), [search, cat])
  const list = data?.results || []
  const openId = open?.id
  const current = useMemo(() => list.find((p) => p.id === openId) || open, [list, open, openId])
  const deals = useMemo(() => [...list].filter((p) => p.status !== 'out' && p.options.some((o) => o.off > 0)).sort((a, b) => Math.max(...b.options.map((o) => o.off)) - Math.max(...a.options.map((o) => o.off))).slice(0, 10), [list])
  const browsing = !search && !cat

  return (
    <>
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-brand-600 via-brand-600 to-brand-800 text-white p-5 md:p-10 mb-5">
        <div className="relative z-10 max-w-md">
          <p className="inline-flex items-center gap-1.5 text-xs font-extrabold bg-white/15 rounded-full px-3 py-1"><Sparkles size={13} className="text-sun-400" /> Priced below MRP, every day</p>
          <h1 className="text-2xl md:text-4xl font-extrabold leading-tight mt-3">{shop?.tagline || 'Fresh groceries, fair prices'}</h1>
          <p className="text-brand-100 text-sm mt-2">Buy a full box or just ½ kg. Your bill shows exactly how much you saved.</p>
          <div className="relative mt-4"><Search size={18} className="absolute left-3.5 top-3.5 text-slate-400" />
            <input className="sinput !pl-11 !py-3.5 shadow-lg !border-0" placeholder="Search sugar, oil, soap…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search products" /></div>
        </div>
        <div aria-hidden className="absolute -right-2 bottom-3 md:right-10 md:bottom-6 flex select-none leading-none">
<<<<<<< HEAD
          <span className="floaty text-5xl md:text-8xl drop-shadow-lg" style={{ '--r': '-12deg' }}>🥕</span><span className="floaty text-6xl md:text-9xl -mx-2 md:-mx-4 drop-shadow-lg" style={{ animationDelay: '.6s' }}>🍎</span><span className="floaty text-5xl md:text-8xl drop-shadow-lg" style={{ '--r': '12deg', animationDelay: '1.2s' }}>🥛</span>
        </div>
      </section>

      <div className="grid grid-cols-3 gap-2 mb-5 -mt-1">
        {[[Timer, 'Quick delivery', 'Packed fresh'], [ShieldCheck, 'Quality checked', 'Expiry tracked'], [Wallet, 'Pay your way', 'Cash or UPI']].map(([Icon, t, s], k) => (
          <motion.div key={t} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 + k * 0.08 }} className="scard px-3 py-2.5 flex items-center gap-2.5">
            <span className="h-9 w-9 shrink-0 grid place-items-center rounded-xl bg-brand-50 text-brand-700"><Icon size={18} /></span>
            <span className="leading-tight min-w-0"><b className="block text-[12px] text-slate-800 truncate">{t}</b><span className="text-[11px] text-slate-400 truncate block">{s}</span></span>
          </motion.div>
        ))}
      </div>

      <div className="flex gap-3 overflow-x-auto no-scrollbar pb-2 -mx-4 px-4 mb-3">
        {[{ id: '', name: 'All', emoji: '🛍️' }, ...(cats.data || [])].map((c) => (
          <motion.button key={c.id} whileTap={{ scale: 0.92 }} whileHover={{ y: -2 }} onClick={() => setCat(String(c.id))} className="flex flex-col items-center gap-1.5 shrink-0 w-[68px]" aria-pressed={cat === String(c.id)}>
            <span className={`h-14 w-14 grid place-items-center rounded-2xl text-2xl transition ${cat === String(c.id) ? 'bg-brand-600 shadow-lg shadow-brand-600/30 scale-105' : 'bg-white shadow-card border border-slate-100'}`}>{c.emoji || '🛒'}</span>
            <span className={`text-[11px] font-bold text-center leading-tight ${cat === String(c.id) ? 'text-brand-700' : 'text-slate-500'}`}>{c.name}</span>
          </motion.button>
=======
          <span className="text-5xl md:text-8xl -rotate-12 drop-shadow-lg">🥕</span><span className="text-6xl md:text-9xl -mx-2 md:-mx-4 drop-shadow-lg">🍎</span><span className="text-5xl md:text-8xl rotate-12 drop-shadow-lg">🥛</span>
        </div>
      </section>

      <div className="flex gap-3 overflow-x-auto no-scrollbar pb-2 -mx-4 px-4 mb-3">
        {[{ id: '', name: 'All', emoji: '🛍️' }, ...(cats.data || [])].map((c) => (
          <button key={c.id} onClick={() => setCat(String(c.id))} className="flex flex-col items-center gap-1.5 shrink-0 w-[68px]" aria-pressed={cat === String(c.id)}>
            <span className={`h-14 w-14 grid place-items-center rounded-2xl text-2xl transition ${cat === String(c.id) ? 'bg-brand-600 shadow-lg shadow-brand-600/30 scale-105' : 'bg-white shadow-card border border-slate-100'}`}>{c.emoji || '🛒'}</span>
            <span className={`text-[11px] font-bold text-center leading-tight ${cat === String(c.id) ? 'text-brand-700' : 'text-slate-500'}`}>{c.name}</span>
          </button>
>>>>>>> f241df9a5e14a9258f90a9dc5095e9bb1760d9d7
        ))}
      </div>

      <ErrorNote msg={error} />
      {browsing && deals.length > 0 && (
        <section className="mb-6">
          <h2 className="font-extrabold text-lg flex items-center gap-2 mb-3"><Tag size={18} className="text-brand-600" /> Best deals today</h2>
<<<<<<< HEAD
          <div className="flex gap-3 overflow-x-auto no-scrollbar -mx-4 px-4 pb-2">{deals.map((p, k) => <Card key={p.id} p={p} i={k} onOpen={setOpen} wide />)}</div>
        </section>
      )}
      <h2 className="font-extrabold text-lg mb-3">{search ? `Results for “${search}”` : cat ? cats.data?.find((c) => String(c.id) === cat)?.name : 'All products'}</h2>
      {loading && !data && (
        <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5" aria-label="Loading products">
          {Array.from({ length: 10 }).map((_, k) => <div key={k} className="scard overflow-hidden"><div className="shimmer aspect-[5/4]" /><div className="p-3 space-y-2"><div className="shimmer h-3 rounded w-4/5" /><div className="shimmer h-3 rounded w-1/2" /><div className="shimmer h-8 rounded-xl" /></div></div>)}
        </div>
      )}
      <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">{list.map((p, k) => <Card key={p.id} p={p} i={k} onOpen={setOpen} />)}</div>
=======
          <div className="flex gap-3 overflow-x-auto no-scrollbar -mx-4 px-4 pb-2">{deals.map((p) => <Card key={p.id} p={p} onOpen={setOpen} wide />)}</div>
        </section>
      )}
      <h2 className="font-extrabold text-lg mb-3">{search ? `Results for “${search}”` : cat ? cats.data?.find((c) => String(c.id) === cat)?.name : 'All products'}</h2>
      <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">{list.map((p) => <Card key={p.id} p={p} onOpen={setOpen} />)}</div>
>>>>>>> f241df9a5e14a9258f90a9dc5095e9bb1760d9d7
      {!loading && data && !list.length && <Empty>Nothing matches “{search}”. Try another word or pick All.</Empty>}
      <ProductSheet product={open ? current : null} onClose={() => setOpen(null)} />
    </>
  )
}
