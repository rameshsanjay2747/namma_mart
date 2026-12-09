import { useEffect, useState } from 'react'
import { MapPin, Printer, Search } from 'lucide-react'
<<<<<<< HEAD
import { useSearchParams } from 'react-router-dom'
=======
>>>>>>> f241df9a5e14a9258f90a9dc5095e9bb1760d9d7
import { api, inr, inrFull, payName } from '../api'
import { useAuth } from '../auth.jsx'
import { Badge, Empty, ErrorNote, Modal, PageHead, useFetch } from '../components/ui.jsx'
import OnlineCustomers, { CustomerPanel } from './OnlineCustomers.jsx'
import { ReceiptModal } from '../components/Receipt.jsx'

const STATUSES = ['pending', 'confirmed', 'packed', 'out_for_delivery', 'delivered', 'cancelled']
const label = (s) => s.replaceAll('_', ' ')

export default function Orders() {
  const { isAdmin } = useAuth()
<<<<<<< HEAD
  const [sp] = useSearchParams()
  const [status, setStatus] = useState(sp.get('status') || '')  // dashboard "Waiting for confirmation" opens this page with status=pending
=======
  const [status, setStatus] = useState('')
>>>>>>> f241df9a5e14a9258f90a9dc5095e9bb1760d9d7
  const [search, setSearch] = useState('')
  const [open, setOpen] = useState(null)
  const [err, setErr] = useState('')
  const [kind, setKind] = useState('online')          // online orders | counter bills (admin can reprint)
  const [bill, setBill] = useState(null)
  const shop = useFetch(() => api('/shop/info/'))
  const [tab, setTab] = useState('orders')           // orders | customers (admin only)
  const [cust, setCust] = useState(null)             // customer id for the popup
  const [pay, setPay] = useState({ amount: '', method: 'cash' })
  const { data, loading, error, reload } = useFetch(() => api('/orders/', { params: { status, type: isAdmin ? kind : 'online', search } }), [status, search, kind])
  const staff = useFetch(() => (isAdmin ? api('/staff/') : Promise.resolve(null)))

  const act = async (path, body) => {
    setErr('')
    try { setOpen(await api(`/orders/${open.id}/${path}/`, { method: 'POST', body })); reload() } catch (x) { setErr(x.message) }
  }

  const balance = Number(open?.balance_due || 0)
  const fullOnly = open?.collect_mode !== 'partial'      // admin chose Full: whole balance must be collected
  useEffect(() => { setPay({ amount: '', method: 'cash' }) }, [open?.id, open?.paid_amount])

  const receive = async (e) => {
    e.preventDefault(); setErr('')
    const amount = fullOnly ? balance : Number(pay.amount)
    if (!(amount > 0)) return setErr('Type the amount received.')
    if (amount > balance) return setErr(`Only ${inrFull(balance)} is pending on this order.`)
    await act('receive-payment', { amount, payment_method: pay.method })
  }

  return (
    <>
      <PageHead title="Online orders" sub="Orders placed on the shop. Update status as they are packed and delivered." />
      {isAdmin && (
        <div className="flex gap-2 mb-4" role="tablist">
          {[['orders', 'Orders'], ['customers', 'Online customers']].map(([k, l]) => (
            <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={tab === k ? 'btn-primary' : 'btn-ghost'}>{l}</button>
          ))}
        </div>
      )}
      {isAdmin && tab === 'customers' ? <OnlineCustomers /> : <>
      <div className="flex flex-wrap gap-3 mb-4">
        <div className="relative flex-1 min-w-[200px]">
          <Search size={16} className="absolute left-3 top-2.5 text-slate-500" />
          <input className="input pl-9" placeholder="Search order number or customer" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        {isAdmin && <select className="input w-full sm:w-auto" value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Type"><option value="online">Online orders</option><option value="pos">Counter bills</option></select>}
        <select className="input w-full sm:w-auto" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status">
          <option value="">Any status</option>{STATUSES.map((s) => <option key={s} value={s}>{label(s)}</option>)}
        </select>
      </div>
      <ErrorNote msg={error} />
      <div className="md:hidden space-y-3">
        {data?.results.map((o) => (
          <button key={o.id} onClick={() => { setErr(''); setOpen(o) }} className="glass p-4 w-full text-left">
            <div className="flex justify-between gap-2"><p className="font-medium">#{o.id} · {o.customer_name}</p><Badge kind={o.status} /></div>
            <p className="text-xs text-slate-500 mt-1">{new Date(o.created_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</p>
            <div className="flex justify-between mt-2 text-sm"><span className="text-slate-400">{payName(o.payment_method)} · {o.payment_status}</span><span className="font-semibold">{inr(o.total_amount)}</span></div>
          </button>
        ))}
        {!loading && !data?.results.length && <div className="glass"><Empty>No orders found for these filters.</Empty></div>}
      </div>
      <div className="glass overflow-x-auto hidden md:block">
        <table className="w-full min-w-[720px]">
          <thead><tr className="border-b border-white/10"><th className="th">Order</th><th className="th">Customer</th><th className="th">Payment</th><th className="th">Status</th><th className="th">Assigned</th><th className="th text-right">Total</th></tr></thead>
          <tbody>
            {data?.results.map((o) => (
              <tr key={o.id} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && setOpen(o)} onClick={() => { setErr(''); setOpen(o) }} className="border-b border-white/5 hover:bg-white/[0.03] cursor-pointer">
                <td className="td text-slate-400">#{o.id}<div className="text-xs text-slate-600">{new Date(o.created_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</div></td>
                <td className="td">{o.customer_name}</td>
                <td className="td">{payName(o.payment_method)} <span className="text-xs text-slate-500">· {o.payment_status}</span></td>
                <td className="td"><Badge kind={o.status} /></td>
                <td className="td text-slate-400">{o.assigned_staff_name || '—'}</td>
                <td className="td text-right">{inr(o.total_amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!loading && !data?.results.length && <Empty>No orders found for these filters.</Empty>}
      </div>
      </>}

      <Modal open={!!open} onClose={() => setOpen(null)} title={`Order #${open?.id}`}>
        {open && (
          <div className="space-y-4">
            <ErrorNote msg={err} />
            <div className="rounded-xl border border-white/10 p-3 text-sm space-y-1">
              <p className="font-medium">{open.customer_name}</p>
              <p className="text-slate-400">{open.customer_phone ? <a href={`tel:${open.customer_phone}`} className="hover:text-neon">{open.customer_phone}</a> : 'No mobile number'}</p>
              <p className="text-slate-400">{open.delivery_address || 'No delivery address'}</p>
              {open.delivery_lat && <a className="inline-flex items-center gap-1 text-neon text-xs hover:underline" target="_blank" rel="noreferrer" href={`https://www.google.com/maps/dir/?api=1&destination=${open.delivery_lat},${open.delivery_lng}`}><MapPin size={13} /> Open the customer's map pin to navigate</a>}
              <p className="text-xs text-slate-500">{payName(open.payment_method)} · {open.payment_status}{open.collect_mode === 'partial' ? ' · partial allowed' : ''}</p>
              {isAdmin && <button className="btn-ghost mt-2" onClick={() => { setCust(open.customer); setOpen(null) }}>View customer, total purchase &amp; payment</button>}
            </div>
            <div className="border border-white/10 rounded-xl divide-y divide-white/5">
              {open.items.map((i) => <div key={i.id} className="flex justify-between text-sm px-3 py-2"><span>{i.product_name}{i.pack_label ? ` (${i.pack_label})` : ''} × {i.qty_text}</span><span>{inrFull(i.amount)}</span></div>)}
              {Number(open.discount_amount) > 0 && <div className="flex justify-between text-sm px-3 py-2"><span>Discount</span><span>-{inrFull(open.discount_amount)}</span></div>}
              <div className="flex justify-between font-medium px-3 py-2"><span>Total</span><span>{inr(open.total_amount)}</span></div>
              <div className="flex justify-between text-sm px-3 py-2"><span>Paid</span><span className="text-neon">{inrFull(open.paid_amount)}</span></div>
              {Number(open.balance_due) > 0 && <div className="flex justify-between text-sm px-3 py-2"><span>Balance</span><span className="text-gold">{inrFull(open.balance_due)}</span></div>}
            </div>
            <button className="btn-ghost w-full" onClick={() => setBill(open)}><Printer size={16} /> View / print bill</button>
            {open.status !== 'cancelled' && balance > 0 && (
              <form onSubmit={receive} className="rounded-xl border border-white/10 p-3 space-y-3">
                <p className="font-medium">Amount received</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div><label className="label" htmlFor="oamt">Amount (₹)</label>
                    {fullOnly
                      ? <input id="oamt" className="input opacity-80" readOnly value={balance.toFixed(2)} />
                      : <input id="oamt" className="input" type="number" step="0.01" min="0.01" max={balance} required placeholder="Type amount received" value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value })} />}</div>
                  <div><label className="label" htmlFor="ometh">Method</label>
                    <select id="ometh" className="input" value={pay.method} onChange={(e) => setPay({ ...pay, method: e.target.value })}>
                      <option value="cash">Cash</option><option value="upi">UPI</option><option value="card">Card</option></select></div>
                </div>
                <p className="text-xs text-slate-400">{fullOnly
                  ? <>Admin set <b className="text-neon">Full</b>: collect the complete {inrFull(balance)}.</>
                  : <>Admin allowed <b className="text-gold">Partial</b>: type what the customer paid. Remaining: <b>{inrFull(Math.max(balance - Number(pay.amount || 0), 0))}</b>.</>}</p>
                <button className="btn-primary w-full">{fullOnly ? `Collect full ${inrFull(balance)}` : 'Record amount'}</button>
              </form>
            )}
            {open.status !== 'cancelled' && open.status !== 'delivered' && (
              <div><label className="label">Update status</label>
                <select className="input" value={open.status} onChange={(e) => act('status', { status: e.target.value })}>
                  {STATUSES.map((s) => <option key={s} value={s}>{label(s)}</option>)}</select>
                <p className="text-xs text-slate-500 mt-1">Cancelling puts the stock back automatically.</p></div>
            )}
            {isAdmin && (
              <div><label className="label">Assigned to (delivery staff)</label>
                <select className="input" value={open.assigned_staff || ''} onChange={(e) => act('assign', { staff_id: e.target.value })}>
                  <option value="">Unassigned</option>{staff.data?.results.filter((s) => s.is_active && s.staff_role === 'delivery').map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
            )}
            <div><p className="label">History</p>
              {open.history.map((h, i) => <p key={i} className="text-xs text-slate-400 py-0.5"><Badge kind={h.status} /> <span className="ml-2">{h.by} · {new Date(h.created_at).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' })}</span></p>)}</div>
          </div>
        )}
      </Modal>
      <ReceiptModal order={bill} shop={shop.data} onClose={() => setBill(null)} />
      {isAdmin && <CustomerPanel customerId={cust} onClose={() => setCust(null)} onChanged={reload} />}
    </>
  )
}
