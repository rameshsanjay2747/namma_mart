import { useState } from 'react'
import { Search, Wallet } from 'lucide-react'
import { api, inr, inrFull, payName } from '../api'
import { Badge, Empty, ErrorNote, Modal, PageHead, useFetch } from '../components/ui.jsx'

const fmt = (d) => new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
const METHODS = [['cash', 'Cash'], ['upi', 'UPI'], ['card', 'Card']]

function Stat({ label, value, tone = '' }) {
  return <div className="glass p-4"><p className="text-xs text-slate-400">{label}</p><p className={`text-2xl font-semibold mt-1 ${tone}`}>{value}</p></div>
}

export default function Customers() {
  const [search, setSearch] = useState('')
  const [type, setType] = useState('')
  const [tab, setTab] = useState('all')             // all | due
  const [open, setOpen] = useState(null)            // ledger payload for the popup
  const [pay, setPay] = useState({ amount: '', method: 'cash' })
  const [err, setErr] = useState('')
  const due = tab === 'due' ? 1 : ''
  const { data, loading, error, reload } = useFetch(() => api('/customers/', { params: { search, type, due } }), [search, type, due])
  const sum = useFetch(() => api('/customers/dues/'))

  const show = async (c) => {
    setErr('')
    try {
      const l = await api(`/customers/${c.id}/ledger/`)
      setOpen(l); setPay({ amount: Number(l.customer.balance) > 0 ? l.customer.balance : '', method: 'cash' })
    } catch (x) { setErr(x.message) }
  }
  const receive = async (e) => {
    e.preventDefault(); setErr('')
    try {
      const l = await api(`/customers/${open.customer.id}/receive-payment/`, { method: 'POST', body: { amount: pay.amount, payment_method: pay.method } })
      setOpen(l); setPay({ amount: Number(l.customer.balance) > 0 ? l.customer.balance : '', method: 'cash' }); reload(); sum.reload()
    } catch (x) { setErr(x.message) }
  }

  const c0 = open?.customer
  const owes = c0 && Number(c0.balance) > 0
  const rows = data?.results || []

  return (
    <>
      <PageHead title="Customers" sub="Registered shoppers and counter customers. Click a customer to see what they owe." />

      <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 mb-5">
        <Stat label="Total pending from customers" value={inrFull(sum.data?.total_due)} tone={Number(sum.data?.total_due) > 0 ? 'text-gold' : 'text-neon'} />
        <Stat label="Customers with balance due" value={sum.data?.customers ?? 0} />
      </div>

      <div className="flex gap-2 mb-4" role="tablist">
        {[['all', 'All customers'], ['due', 'Pending balance']].map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={tab === k ? 'btn-primary' : 'btn-ghost'}>{l}</button>
        ))}
      </div>

      <div className="flex flex-wrap gap-3 mb-4">
        <div className="relative flex-1 min-w-[200px]">
          <Search size={16} className="absolute left-3 top-2.5 text-slate-500" />
          <input className="input pl-9" placeholder="Search name, phone or email" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <select className="input w-full sm:w-auto" value={type} onChange={(e) => setType(e.target.value)} aria-label="Customer type">
          <option value="">Online + counter</option><option value="online">Online</option><option value="offline">Counter</option>
        </select>
      </div>
      <ErrorNote msg={!open ? error || err : ''} />

      {/* phones: cards */}
      <div className="md:hidden space-y-3">
        {rows.map((c) => (
          <button key={c.id} onClick={() => show(c)} className="glass p-4 w-full text-left">
            <div className="flex justify-between gap-2"><p className="font-medium">{c.customer_name}</p>
              {Number(c.balance) > 0 ? <Badge kind="pending">Due {inr(c.balance)}</Badge> : <Badge kind="delivered">Paid up</Badge>}</div>
            <p className="text-sm text-slate-400">{c.phone || c.email || '—'}</p>
            <div className="grid grid-cols-3 gap-2 mt-3 text-sm">
              <div className="rounded-xl bg-white/5 px-3 py-2"><p className="text-xs text-slate-400">Billed</p>{inr(c.total_spent)}</div>
              <div className="rounded-xl bg-white/5 px-3 py-2"><p className="text-xs text-slate-400">Paid</p><span className="text-neon">{inr(c.total_paid)}</span></div>
              <div className="rounded-xl bg-white/5 px-3 py-2"><p className="text-xs text-slate-400">Pays by</p>{c.payment_methods.map(payName).join(', ') || '—'}</div>
            </div>
          </button>
        ))}
        {!loading && !rows.length && <div className="glass"><Empty>{tab === 'due' ? 'No pending balances. Everyone has paid in full.' : 'No customers found.'}</Empty></div>}
      </div>

      <div className="glass overflow-x-auto hidden md:block">
        <table className="w-full min-w-[820px]">
          <thead><tr className="border-b border-white/10">
            <th className="th">Name</th><th className="th">Contact</th><th className="th">Type</th><th className="th">Payment method</th>
            <th className="th text-right">Billed</th><th className="th text-right">Paid</th><th className="th text-right">Balance</th>
          </tr></thead>
          <tbody>
            {rows.map((c) => (
              <tr key={c.id} tabIndex={0} onClick={() => show(c)} onKeyDown={(e) => e.key === 'Enter' && show(c)} className="border-b border-white/5 hover:bg-white/[0.03] cursor-pointer">
                <td className="td font-medium">{c.customer_name}</td>
                <td className="td text-slate-400">{c.phone || c.email || '—'}{c.phone && c.email ? <div className="text-xs text-slate-600">{c.email}</div> : null}</td>
                <td className="td"><Badge kind={c.customer_type}>{c.customer_type === 'online' ? 'Online' : 'Counter'}</Badge></td>
                <td className="td">{c.payment_methods.length ? c.payment_methods.map(payName).join(', ') : '—'}</td>
                <td className="td text-right">{inr(c.total_spent)}</td>
                <td className="td text-right text-neon">{inr(c.total_paid)}</td>
                <td className={`td text-right font-medium ${Number(c.balance) > 0 ? 'text-gold' : 'text-slate-500'}`}>{inr(c.balance)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!loading && !rows.length && <Empty>{tab === 'due' ? 'No pending balances. Everyone has paid in full.' : 'No customers found.'}</Empty>}
      </div>

      {/* customer popup */}
      <Modal open={!!open} onClose={() => setOpen(null)} title={c0 ? c0.customer_name : ''} wide>
        {open && (
          <div className="space-y-4 text-sm">
            <p className="text-slate-400 -mt-2">{c0.phone || c0.email || 'No contact saved'}</p>
            <div role="status" className={`rounded-xl border px-4 py-3 ${owes ? 'border-amber-400/30 bg-amber-400/10 text-amber-200' : 'border-neon/30 bg-neon/10 text-neon'}`}>
              {owes ? <>Balance pending: <b>{inrFull(c0.balance)}</b>. This customer has not paid in full.</> : <>All paid. This customer has no balance pending.</>}
            </div>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-white/5 py-2"><p className="text-xs text-slate-400">Billed</p><p className="font-semibold">{inrFull(c0.total_spent)}</p></div>
              <div className="rounded-xl bg-white/5 py-2"><p className="text-xs text-slate-400">Paid</p><p className="font-semibold text-neon">{inrFull(c0.total_paid)}</p></div>
              <div className="rounded-xl bg-white/5 py-2"><p className="text-xs text-slate-400">Balance</p><p className={`font-semibold ${owes ? 'text-gold' : ''}`}>{inrFull(c0.balance)}</p></div>
            </div>

            {owes && (
              <form onSubmit={receive} className="rounded-xl border border-white/10 p-3 space-y-3">
                <ErrorNote msg={err} />
                <p className="font-medium flex items-center gap-2"><Wallet size={15} /> Receive payment</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div><label className="label" htmlFor="ramt">Amount (₹)</label>
                    <input id="ramt" className="input" type="number" step="0.01" min="0.01" max={c0.balance} required value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value })} /></div>
                  <div><label className="label" htmlFor="rmeth">Method</label>
                    <select id="rmeth" className="input" value={pay.method} onChange={(e) => setPay({ ...pay, method: e.target.value })}>{METHODS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
                </div>
                <p className="text-xs text-slate-500">Applied to the oldest unpaid bills first.</p>
                <button className="btn-primary w-full">Record payment</button>
              </form>
            )}
            {!owes && err && <ErrorNote msg={err} />}

            <div>
              <p className="label">Bills with balance</p>
              {open.orders.filter((o) => Number(o.due) > 0).map((o) => (
                <div key={o.id} className="flex justify-between py-1.5 border-b border-white/5">
                  <span>#{o.id} · {fmt(o.created_at)} · {o.order_type === 'pos' ? 'Counter' : 'Online'}</span>
                  <span className="text-gold">{inrFull(o.due)} <span className="text-slate-500">of {inrFull(o.total_amount)}</span></span>
                </div>
              ))}
              {!open.orders.some((o) => Number(o.due) > 0) && <p className="text-slate-500">None. Every bill is paid.</p>}
            </div>
            <div>
              <p className="label">Payments received</p>
              {open.payments.map((p) => (
                <div key={p.id} className="flex justify-between py-1.5 border-b border-white/5">
                  <span>{fmt(p.created_at)} · {payName(p.payment_method)} · bill #{p.order}</span><span className="text-neon">{inrFull(p.amount)}</span>
                </div>
              ))}
              {!open.payments.length && <p className="text-slate-500">No payments yet.</p>}
            </div>
          </div>
        )}
      </Modal>
    </>
  )
}
