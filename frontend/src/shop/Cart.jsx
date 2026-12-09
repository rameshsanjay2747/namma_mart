import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Banknote, ChevronRight, CreditCard, MapPin, PartyPopper, Plus, Smartphone, Trash2 } from 'lucide-react'
import { api, fmtQty, inrP } from '../api'
import { Empty, ErrorNote, ProductImg } from '../components/ui.jsx'
import { Stepper } from './Stepper.jsx'
import { useShop } from './ShopLayout.jsx'

const r3 = (n) => Math.round(n * 1000) / 1000
const METHODS = [['cod', 'Cash on delivery', Banknote], ['upi', 'UPI on delivery', Smartphone], ['card', 'Card on delivery', CreditCard]]

export default function Cart() {
  const { cart, setCart, setQty, addr, openLocation, openMap } = useShop()
  const nav = useNavigate()
  const [method, setMethod] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  const place = async () => {
    setBusy(true); setErr('')
    try { await api('/shop/checkout/', { method: 'POST', body: { address_id: addr.id, payment_method: method } }); setCart({ items: [], count: 0, total: 0, mrp_total: 0, savings: 0 }); nav('/shop/orders') }
    catch (x) { setErr(x.message) } finally { setBusy(false) }
  }
  if (!cart.items.length) return (
    <div className="text-center py-16"><div className="text-7xl mb-3">🛒</div><h1 className="text-xl font-extrabold">Your cart is empty</h1>
      <p className="text-slate-500 text-sm mt-1 mb-5">Add something fresh from the shop.</p><Link to="/shop" className="sbtn-primary">Browse the shop</Link></div>
  )
  const discount = Math.max(cart.mrp_total - cart.total, 0)

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_380px] items-start pb-24 md:pb-0">
      <div className="space-y-4">
        <h1 className="text-xl font-extrabold">Your cart</h1>
        {cart.savings > 0 && (
          <div className="flex items-center gap-3 rounded-2xl bg-gradient-to-r from-emerald-100 to-sun-300/40 border border-emerald-200 p-3.5">
            <PartyPopper className="text-emerald-700 shrink-0" /><p className="text-sm font-bold text-emerald-900">You are saving <span className="text-base font-extrabold">{inrP(cart.savings)}</span> on this order compared to MRP!</p>
          </div>
        )}
        <div className="scard divide-y divide-slate-100">
          {cart.items.map((i) => (
            <div key={i.key} className="p-3.5 flex items-center gap-3">
              <ProductImg src={i.image} emoji={i.emoji} name={i.name} className="h-16 w-16 rounded-xl shrink-0" textSize="text-3xl" />
              <div className="flex-1 min-w-0">
                <p className="font-bold text-sm leading-snug">{i.name}</p>
                <p className="text-xs text-slate-400">{i.pack ? i.label : i.unit === 'piece' ? 'Per piece' : `Loose · ${inrP(i.price)}/${i.unit === 'kg' ? 'kg' : 'L'}`}</p>
                <div className="mt-2"><Stepper small label={i.pack || i.unit === 'piece' ? i.quantity : fmtQty(i.quantity, i.unit)}
                  onMinus={() => setQty(i.product, i.pack, r3(i.quantity - Number(i.step)))} onPlus={() => setQty(i.product, i.pack, r3(i.quantity + Number(i.step)))} /></div>
              </div>
              <div className="text-right">
                <p className="font-extrabold">{inrP(i.line_total)}</p>
                {i.mrp > i.price && <p className="text-xs text-slate-400 line-through">{inrP(i.mrp * i.quantity)}</p>}
                <button aria-label={`Remove ${i.name}`} className="mt-2 text-slate-300 hover:text-red-500" onClick={() => setQty(i.product, i.pack, 0)}><Trash2 size={16} /></button>
              </div>
            </div>
          ))}
        </div>
      </div>

      <aside className="space-y-4 lg:sticky lg:top-24">
        <div className="scard p-4">
          <h2 className="font-extrabold mb-2.5">Delivery address</h2>
          {addr ? (
            <button onClick={openLocation} className="w-full flex items-center gap-3 text-left">
              <span className="h-10 w-10 rounded-full bg-brand-50 grid place-items-center text-brand-600 shrink-0"><MapPin size={18} /></span>
              <span className="flex-1 text-sm min-w-0"><b>{addr.label || 'Home'}</b><span className="block text-slate-500 truncate">{addr.address}, {addr.city} - {addr.pincode}</span></span>
              <span className="text-brand-700 text-sm font-extrabold flex items-center">Change <ChevronRight size={16} /></span>
            </button>
          ) : <button className="sbtn-soft w-full" onClick={openMap}><Plus size={16} /> Add delivery address (use map)</button>}
        </div>

        <div className="scard p-4">
          <h2 className="font-extrabold mb-2.5">Payment <span className="text-xs font-semibold text-slate-400">· pay when your order arrives</span></h2>
          <div className="space-y-2">
            {METHODS.map(([k, t, Icon]) => (
              <button key={k} onClick={() => setMethod(k)} className={`w-full flex items-center gap-3 rounded-xl border px-3.5 py-3 text-left text-sm font-bold ${method === k ? 'border-brand-500 bg-brand-50 text-brand-800' : 'border-slate-200 text-slate-600'}`} aria-pressed={method === k}>
                <Icon size={18} />{t}<span className={`ml-auto h-4 w-4 rounded-full border-2 ${method === k ? 'border-brand-600 bg-brand-600 ring-2 ring-white ring-inset' : 'border-slate-300'}`} /></button>
            ))}
          </div>
        </div>

        <div className="scard p-4 text-sm space-y-2">
          <h2 className="font-extrabold mb-1">Bill details</h2>
          <div className="flex justify-between text-slate-500"><span>Item total (MRP)</span><span className={discount > 0 ? 'line-through' : ''}>{inrP(cart.mrp_total)}</span></div>
          {discount > 0 && <div className="flex justify-between text-emerald-700 font-bold"><span>Savings on MRP</span><span>- {inrP(discount)}</span></div>}
          <div className="flex justify-between text-slate-500"><span>Delivery</span><span className="text-emerald-700 font-bold">FREE</span></div>
          <div className="flex justify-between text-lg font-extrabold border-t border-slate-100 pt-3"><span>To pay</span><span>{inrP(cart.total)}</span></div>
        </div>

        <ErrorNote msg={err} />
        <div className="fixed md:static bottom-16 inset-x-0 z-40 p-3 md:p-0 bg-white md:bg-transparent border-t md:border-0 border-slate-100">
          <button className="sbtn-primary w-full !py-3.5 text-base" disabled={busy || !addr || !method} onClick={place}>{busy ? 'Placing order…' : `Place order · ${inrP(cart.total)}`}</button>
          {!addr && <p className="text-xs text-center text-slate-500 mt-1.5">Add a delivery address to continue.</p>}
          {addr && !method && <p className="text-xs text-center text-amber-600 mt-1.5">Choose a payment method.</p>}
        </div>
      </aside>
    </div>
  )
}
