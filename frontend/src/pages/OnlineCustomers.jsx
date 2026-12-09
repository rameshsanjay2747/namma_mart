import { useEffect, useState } from 'react'
import { MapPin, Phone, Search, Truck, Wallet } from 'lucide-react'
import { api, inr, inrFull, payName } from '../api'
import { Badge, Empty, ErrorNote, Modal, useFetch } from '../components/ui.jsx'

const fmt = (d) => new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
const METHODS = [['cash', 'Cash'], ['upi', 'UPI'], ['card', 'Card']]

/* ---------- popup for one online customer (admin only) ---------- */
export function CustomerPanel({ customerId, onClose, onChanged }) {
  const [led, setLed] = useState(null)
  const [err, setErr] = useState('')
  const [mode, setMode] = useState('full')          // full | partial
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState('cash')
  const [busy, setBusy] = useState(false)
  const staff = useFetch(() => api('/staff/'))

  const sync = (l) => {
    setLed(l)
    const m = l.orders.some((o) => Number(o.due) > 0 && o.collect_mode === 'partial') ? 'partial' : 'full'
    setMode(m); setAmount('')
  }
  useEffect(() => {
    if (!customerId) { setLed(null); return }
    setErr(''); api(`/online-customers/${customerId}/ledger/`).then(sync).catch((x) => setErr(x.message))
  }, [customerId])

  const c = led?.customer
  const balance = Number(c?.balance || 0)
  const owes = balance > 0
  const typed = Number(amount || 0)
  const left = Math.max(balance - typed, 0)
  const partialOk = mode === 'partial' && typed >= 0 && typed < balance
  const open = led?.orders.filter((o) => !['delivered', 'cancelled'].includes(o.status)) || []
  const assignedIds = [...new Set(open.map((o) => o.assigned_staff || ''))]
  const assigned = assignedIds.length === 1 ? assignedIds[0] : ''
  const mixed = assignedIds.length > 1

  const post = async (path, body) => {
    setErr(''); setBusy(true)
    try { sync(await api(`/online-customers/${customerId}/${path}/`, { method: 'POST', body })); onChanged?.() }
    catch (x) { setErr(x.message) } finally { setBusy(false) }
  }
  const collect = (e) => {
    e.preventDefault()
    if (mode === 'full') return post('collect', { mode: 'full', payment_method: method })
    if (!partialOk) return setErr(`Partial amount must be below ${inrFull(balance)}. Choose Full to collect everything.`)
    post('collect', { mode: 'partial', amount: typed, payment_method: method })
  }

  return (
    <Modal open={!!customerId} onClose={onClose} title={c ? c.customer_name : 'Customer'} wide>
      {!led ? <><ErrorNote msg={err} /><p className="text-sm text-slate-500">Loading…</p></> : (
        <div className="space-y-4 text-sm">
          <ErrorNote msg={err} />
          {/* contact + address */}
          <div className="rounded-xl border border-white/10 p-3 space-y-2">
            <p className="flex items-center gap-2"><Phone size={15} className="text-neon" />
              {c.phone ? <a href={`tel:${c.phone}`} className="hover:text-neon">{c.phone}</a> : <span className="text-slate-500">No mobile number saved</span>}</p>
            {c.addresses.length ? c.addresses.map((a, i) => <p key={i} className="flex gap-2 text-slate-300"><MapPin size={15} className="text-neon shrink-0 mt-0.5" />{a}</p>)
              : <p className="flex gap-2 text-slate-500"><MapPin size={15} className="shrink-0 mt-0.5" />No address saved</p>}
          </div>

          {/* totals */}
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-white/5 py-2"><p className="text-xs text-slate-400">Total purchase</p><p className="font-semibold">{inrFull(c.total_spent)}</p><p className="text-[11px] text-slate-500">{c.orders_count} orders</p></div>
            <div className="rounded-xl bg-white/5 py-2"><p className="text-xs text-slate-400">Paid</p><p className="font-semibold text-neon">{inrFull(c.total_paid)}</p></div>
            <div className="rounded-xl bg-white/5 py-2"><p className="text-xs text-slate-400">Balance</p><p className={`font-semibold ${owes ? 'text-gold' : ''}`}>{inrFull(c.balance)}</p></div>
          </div>

          {/* assign staff */}
          <div>
            <label className="label flex items-center gap-1" htmlFor="astaff"><Truck size={13} /> Assign delivery staff {open.length ? `(${open.length} open order${open.length > 1 ? 's' : ''})` : ''}</label>
            <select id="astaff" className="input" disabled={!open.length || busy} value={assigned} onChange={(e) => post('assign', { staff_id: e.target.value })}>
              <option value="">{mixed ? 'Different staff on different orders' : 'Unassigned'}</option>
              {staff.data?.results.filter((s) => s.is_active && s.staff_role === 'delivery').map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            {!open.length && <p className="text-xs text-slate-500 mt-1">No open orders to assign.</p>}
          </div>

          {/* payment option */}
          {owes ? (
            <form onSubmit={collect} className="rounded-xl border border-white/10 p-3 space-y-3">
              <p className="font-medium flex items-center gap-2"><Wallet size={15} /> Payment option</p>
              <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Payment option">
                {[['partial', 'Partial', 'Customer pays some now, rest stays due'], ['full', 'Full', 'Whole balance must be collected']].map(([k, t, d]) => (
                  <button type="button" key={k} role="radio" aria-checked={mode === k} onClick={() => { setMode(k); setAmount(''); setErr('') }}
                    className={`rounded-xl border px-3 py-2 text-left transition ${mode === k ? 'border-accent/60 bg-accent/10' : 'border-white/10 hover:bg-white/5'}`}>
                    <span className={`font-semibold ${mode === k ? 'text-accent-soft' : ''}`}>{t}</span><span className="block text-[11px] text-slate-400">{d}</span>
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div><label className="label" htmlFor="camt">Amount (₹)</label>
                  {mode === 'full'
                    ? <input id="camt" className="input opacity-80" readOnly value={balance.toFixed(2)} />
                    : <input id="camt" className="input" type="number" step="0.01" min="0" max={balance - 0.01} placeholder="Amount received now" value={amount} onChange={(e) => setAmount(e.target.value)} />}</div>
                <div><label className="label" htmlFor="cmeth">Method</label>
                  <select id="cmeth" className="input" value={method} onChange={(e) => setMethod(e.target.value)}>{METHODS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
              </div>
              {mode === 'partial'
                ? <p className="text-xs text-slate-400">Remaining after this: <b className="text-gold">{inrFull(left)}</b>. Order stays pending for this amount, even after delivery.</p>
                : <p className="text-xs text-slate-400">Full is compulsory: the complete <b className="text-neon">{inrFull(balance)}</b> is collected, nothing less.</p>}
              <button className="btn-primary w-full" disabled={busy || (mode === 'partial' && !partialOk)}>
                {mode === 'full' ? `Collect full ${inrFull(balance)}` : typed > 0 ? `Record partial ${inrFull(typed)}` : 'Save as partial (nothing collected now)'}
              </button>
            </form>
          ) : <div role="status" className="rounded-xl border border-neon/30 bg-neon/10 text-neon px-4 py-3">All paid. No balance pending.</div>}

          {/* orders */}
          <div><p className="label">Orders</p>
            {led.orders.map((o) => (
              <div key={o.id} className="flex flex-wrap justify-between gap-x-3 py-1.5 border-b border-white/5">
                <span>#{o.id} · {fmt(o.created_at)} <Badge kind={o.status} /> {o.assigned_staff_name && <span className="text-xs text-slate-500">→ {o.assigned_staff_name}</span>}</span>
                <span>{inrFull(o.total_amount)}{Number(o.due) > 0 && <span className="text-gold"> · due {inrFull(o.due)}{o.collect_mode === 'partial' ? ' (partial)' : ''}</span>}</span>
              </div>))}
            {!led.orders.length && <p className="text-slate-500">No orders yet.</p>}
          </div>
          <div><p className="label">Payments received</p>
            {led.payments.map((p) => (
              <div key={p.id} className="flex justify-between py-1.5 border-b border-white/5">
                <span>{fmt(p.created_at)} · {payName(p.payment_method)} · order #{p.order}</span><span className="text-neon">{inrFull(p.amount)}</span></div>))}
            {!led.payments.length && <p className="text-slate-500">No payments yet.</p>}
          </div>
        </div>
      )}
    </Modal>
  )
}

/* ---------- list of online customers ---------- */
export default function OnlineCustomers() {
  const [search, setSearch] = useState('')
  const [due, setDue] = useState('')
  const [sel, setSel] = useState(null)
  const { data, loading, error, reload } = useFetch(() => api('/online-customers/', { params: { search, due } }), [search, due])
  const rows = data?.results || []

  return (
    <>
      <div className="flex flex-wrap gap-3 mb-4">
        <div className="relative flex-1 min-w-[200px]">
          <Search size={16} className="absolute left-3 top-2.5 text-slate-500" />
          <input className="input pl-9" placeholder="Search name, mobile or email" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <select className="input w-full sm:w-auto" value={due} onChange={(e) => setDue(e.target.value)} aria-label="Balance filter">
          <option value="">All online customers</option><option value="1">Pending balance only</option>
        </select>
      </div>
      <ErrorNote msg={error} />
      <div className="md:hidden space-y-3">
        {rows.map((c) => (
          <button key={c.id} onClick={() => setSel(c.id)} className="glass p-4 w-full text-left">
            <div className="flex justify-between gap-2"><p className="font-medium">{c.customer_name}</p>
              {Number(c.balance) > 0 ? <Badge kind="pending">Due {inr(c.balance)}</Badge> : <Badge kind="delivered">Paid up</Badge>}</div>
            <p className="text-sm text-slate-400">{c.phone || '—'}</p>
            <p className="text-xs text-slate-500 mt-1">{c.orders_count} orders · {inr(c.total_spent)} purchased</p>
          </button>
        ))}
        {!loading && !rows.length && <div className="glass"><Empty>No online customers found.</Empty></div>}
      </div>
      <div className="glass overflow-x-auto hidden md:block">
        <table className="w-full min-w-[720px]">
          <thead><tr className="border-b border-white/10"><th className="th">Customer</th><th className="th">Mobile</th><th className="th text-right">Orders</th><th className="th text-right">Total purchase</th><th className="th text-right">Balance</th></tr></thead>
          <tbody>
            {rows.map((c) => (
              <tr key={c.id} tabIndex={0} onClick={() => setSel(c.id)} onKeyDown={(e) => e.key === 'Enter' && setSel(c.id)} className="border-b border-white/5 hover:bg-white/[0.03] cursor-pointer">
                <td className="td font-medium">{c.customer_name}<div className="text-xs text-slate-600 truncate max-w-[260px]">{c.addresses[0] || 'No address'}</div></td>
                <td className="td text-slate-400">{c.phone || '—'}</td>
                <td className="td text-right">{c.orders_count}</td>
                <td className="td text-right">{inr(c.total_spent)}</td>
                <td className={`td text-right font-medium ${Number(c.balance) > 0 ? 'text-gold' : 'text-slate-500'}`}>{inr(c.balance)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!loading && !rows.length && <Empty>No online customers found.</Empty>}
      </div>
      <CustomerPanel customerId={sel} onClose={() => setSel(null)} onChanged={reload} />
    </>
  )
}
