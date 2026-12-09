import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, ChefHat, PackageCheck, ReceiptText, Truck, Hourglass } from 'lucide-react'
import { api, inrP, payName } from '../api'
import { Empty, ErrorNote, useFetch } from '../components/ui.jsx'
import { ReceiptModal } from '../components/Receipt.jsx'
import { useShop } from './ShopLayout.jsx'

const STEPS = [['pending', 'Placed', Hourglass], ['confirmed', 'Confirmed', Check], ['packed', 'Packed', PackageCheck], ['out_for_delivery', 'On the way', Truck], ['delivered', 'Delivered', ChefHat]]
const TONE = { pending: 'bg-amber-50 text-amber-700', confirmed: 'bg-sky-50 text-sky-700', packed: 'bg-pink-50 text-pink-700', out_for_delivery: 'bg-orange-50 text-orange-700', delivered: 'bg-emerald-100 text-emerald-800', cancelled: 'bg-red-50 text-red-600' }

export default function MyOrders() {
  const { shop } = useShop()
  const { data, error, loading, reload } = useFetch(() => api('/shop/orders/'))
  const [err, setErr] = useState('')
  const [bill, setBill] = useState(null)
  const cancel = async (id) => {
    if (!confirm('Cancel this order?')) return
    setErr('')
    try { await api(`/shop/orders/${id}/cancel/`, { method: 'POST' }); reload() } catch (x) { setErr(x.message) }
  }
  return (
    <>
      <h1 className="text-xl font-extrabold mb-4">My orders</h1>
      <ErrorNote msg={error || err} />
      <div className="space-y-4 max-w-2xl">
        {data?.map((o) => {
          const at = STEPS.findIndex(([k]) => k === o.status)
          return (
            <div key={o.id} className="scard p-4">
              <div className="flex justify-between gap-2">
                <div><p className="font-extrabold">Order #{o.id}</p><p className="text-xs text-slate-400">{new Date(o.created_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</p></div>
                <div className="text-right"><span className={`inline-block text-xs font-extrabold rounded-full px-2.5 py-1 capitalize ${TONE[o.status]}`}>{o.status.replaceAll('_', ' ')}</span><p className="font-extrabold mt-1">{inrP(o.total_amount)}</p></div>
              </div>
              {o.status !== 'cancelled' && (
                <ol className="flex mt-4 mb-1" aria-label={`Progress: ${o.status}`}>
                  {STEPS.map(([k, t, Icon], i) => (
                    <li key={k} className="flex-1 flex flex-col items-center text-center relative">
                      {i > 0 && <span className={`absolute top-4 right-1/2 w-full h-0.5 ${i <= at ? 'bg-brand-500' : 'bg-slate-200'}`} />}
                      <span className={`relative z-10 h-8 w-8 rounded-full grid place-items-center ${i <= at ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-400'}`}><Icon size={15} /></span>
                      <span className={`text-[10px] mt-1 font-bold leading-tight ${i <= at ? 'text-brand-700' : 'text-slate-400'}`}>{t}</span>
                    </li>
                  ))}
                </ol>
              )}
              <ul className="mt-3 text-sm divide-y divide-slate-50">
                {o.items.map((i) => <li key={i.id} className="flex justify-between py-1.5 gap-3"><span className="text-slate-600">{i.product_name}{i.pack_label ? ` · ${i.pack_label}` : ''} <span className="text-slate-400">× {i.qty_text}</span></span><span className="font-semibold">{inrP(i.amount)}</span></li>)}
              </ul>
              {o.delivery_address && <p className="text-xs text-slate-400 mt-2">Delivering to {o.delivery_address} · {payName(o.payment_method)}</p>}
              {Number(o.you_saved) > 0 && o.status !== 'cancelled' && <p className="mt-3 text-sm font-extrabold text-emerald-800 bg-emerald-50 border border-emerald-100 rounded-xl px-3 py-2">🎉 You saved {inrP(o.you_saved)} on this order</p>}
              <div className="flex gap-2 mt-3">
                <button className="sbtn-ghost flex-1 !py-2" onClick={() => setBill(o)}><ReceiptText size={16} /> View bill</button>
                {['pending', 'confirmed'].includes(o.status) && <button className="sbtn-ghost flex-1 !py-2 !text-red-600 !border-red-200" onClick={() => cancel(o.id)}>Cancel order</button>}
              </div>
            </div>
          )
        })}
      </div>
      {!loading && !data?.length && <div className="text-center py-14"><div className="text-6xl mb-3">🧾</div><p className="font-extrabold">No orders yet</p><p className="text-sm text-slate-500 mb-4">Your first order will show up here.</p><Link to="/shop" className="sbtn-primary">Start shopping</Link></div>}
      <ReceiptModal order={bill} shop={shop} onClose={() => setBill(null)} />
    </>
  )
}
