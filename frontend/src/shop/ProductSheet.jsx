import { useState } from 'react'
import { fmtQty, inrP, perUnit } from '../api'
import { ProductImg } from '../components/ui.jsx'
import Sheet from './Sheet.jsx'
import { AddButton, Stepper } from './Stepper.jsx'
import { useShop } from './ShopLayout.jsx'

const r3 = (n) => Math.round(n * 1000) / 1000
const CHIPS = [0.1, 0.25, 0.5, 1, 2]

export const offText = (o) => (o.mrp > o.price ? `${o.off >= 1 ? `${o.off}% off` : `₹${Math.round(o.mrp - o.price)} off`}` : '')

// type any loose amount, e.g. 5 kg or 0.75 kg
function CustomQty({ p, o, step, q, setQty }) {
  const [v, setV] = useState('')
  const [msg, setMsg] = useState('')
  const apply = () => {
    const n = Number(v)
    if (!n || n <= 0) return setMsg('Enter an amount.')
    const snapped = r3(Math.round(n / step) * step)
    if (snapped > Number(o.max_qty) + 1e-9) return setMsg(`Only ${fmtQty(o.max_qty, p.unit)} available.`)
    setMsg(''); setQty(p.id, null, snapped); setV('')
  }
  return (
    <div className="mt-3">
      <div className="flex gap-2">
        <input className="flex-1 min-w-0 rounded-xl border border-slate-300 px-3 py-2 text-sm" type="number" inputMode="decimal" min={step} step="any" placeholder={`Type ${perUnit(p.unit)} (e.g. 5)`} aria-label={`Custom amount in ${perUnit(p.unit)}`}
          value={v} onChange={(e) => { setV(e.target.value); setMsg('') }} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); apply() } }} />
        <button type="button" onClick={apply} className="rounded-xl bg-brand-600 text-white font-extrabold text-sm px-4 py-2 active:scale-95">{q > 0 ? 'Set' : 'Add'}</button>
      </div>
      {msg && <p className="text-xs text-red-600 mt-1">{msg}</p>}
    </div>
  )
}

// all the ways to buy one product: sealed packs (1 L bottle, combo of 4) and loose (100 g, ½ kg)
export default function ProductSheet({ product: p, onClose }) {
  const { qtyOf, setQty } = useShop()
  if (!p) return <Sheet open={false} />
  return (
    <Sheet open onClose={onClose} title={p.product_name}>
      <div className="flex gap-4 mb-4">
        <ProductImg src={p.image} emoji={p.emoji} name={p.product_name} className="h-24 w-24 rounded-2xl shrink-0" textSize="text-5xl" />
        <div className="min-w-0"><p className="text-xs font-bold text-brand-700">{p.category_name}</p>
          {p.description && <p className="text-sm text-slate-500 mt-1">{p.description}</p>}
          {p.status === 'low' && <p className="inline-block mt-2 text-xs font-extrabold text-orange-700 bg-orange-50 border border-orange-200 rounded-full px-2.5 py-1">Only {p.left_text} left</p>}
          {p.status === 'out' && <p className="inline-block mt-2 text-xs font-extrabold text-slate-600 bg-slate-100 rounded-full px-2.5 py-1">Coming soon</p>}</div>
      </div>
      <div className="space-y-3">
        {p.options.map((o) => {
          const q = qtyOf(p.id, o.pack)
          const out = Number(o.max_qty) <= 0
          const step = Number(o.step)
          return (
            <div key={o.key} className={`rounded-2xl border p-3.5 ${q > 0 ? 'border-brand-500 bg-brand-50/60' : 'border-slate-200'}`}>
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-extrabold text-slate-900">{o.kind === 'pack' ? o.label : `Loose · per ${perUnit(p.unit)}`}</p>
                  <p className="text-sm mt-0.5"><b className="text-slate-900">{inrP(o.price)}</b>{o.kind === 'loose' && p.unit !== 'piece' ? ` / ${perUnit(p.unit)}` : ''}
                    {o.mrp > o.price && <span className="text-slate-400 line-through ml-2">{inrP(o.mrp)}</span>}
                    {o.mrp > o.price && <span className="ml-2 text-xs font-extrabold text-emerald-700 bg-emerald-100 rounded-md px-1.5 py-0.5">{offText(o)}</span>}</p>
                  <p className="text-xs text-slate-400 mt-0.5">{out ? 'Out of stock' : o.kind === 'pack' ? `${fmtQty(o.size, p.unit)} each${o.max_qty <= 10 ? ` · ${o.max_qty} left` : ''}` : p.status === 'low' ? `${p.left_text} available` : 'Any amount you need'}</p>
                </div>
                {o.kind === 'pack' || p.unit === 'piece' ? (
                  out ? <AddButton disabled>Sold out</AddButton>
                    : q > 0 ? <Stepper label={q} onMinus={() => setQty(p.id, o.pack, q - 1)} onPlus={() => setQty(p.id, o.pack, q + 1)} />
                      : <AddButton onClick={() => setQty(p.id, o.pack, 1)} />
                ) : q > 0 ? (
                  <Stepper label={fmtQty(q, p.unit)} onMinus={() => setQty(p.id, null, r3(q - step))} onPlus={() => setQty(p.id, null, r3(q + step))} />
                ) : out ? <AddButton disabled>Sold out</AddButton> : null}
              </div>
              {o.kind === 'loose' && p.unit !== 'piece' && q === 0 && !out && (
                <div className="flex flex-wrap gap-2 mt-3">
                  {CHIPS.filter((c) => c >= step - 1e-9 && c <= Number(o.max_qty) + 1e-9 && Math.abs(c / step - Math.round(c / step)) < 1e-6).map((c) => (
                    <button key={c} onClick={() => setQty(p.id, null, c)} className="rounded-xl border border-brand-300 bg-white text-brand-700 font-extrabold text-sm px-3.5 py-2 active:scale-95">
                      {fmtQty(c, p.unit)} <span className="font-semibold text-slate-400 text-xs">{inrP(o.price * c)}</span></button>
                  ))}
                </div>
              )}
              {o.kind === 'loose' && p.unit !== 'piece' && !out && <CustomQty p={p} o={o} step={step} q={q} setQty={setQty} />}
              {o.kind === 'loose' && q > 0 && <p className="text-xs text-slate-500 mt-2">{fmtQty(q, p.unit)} = <b>{inrP(o.price * q)}</b></p>}
            </div>
          )
        })}
      </div>
      <button className="sbtn-primary w-full mt-5 !py-3.5" onClick={onClose}>Done</button>
    </Sheet>
  )
}
