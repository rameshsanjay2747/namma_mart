import { useState } from 'react'
import { CalendarClock, Handshake, Trash2, CalendarPlus } from 'lucide-react'
import { addDays, api, fmtDate, inrFull, todayISO } from '../api'
import { useAuth } from '../auth.jsx'
import SearchBox, { matches } from '../components/SearchBox.jsx'
import DateField from '../components/DateField.jsx'
import { Badge, Empty, ErrorNote, ExpiryBadge, Modal, PageHead, ProductImg, useFetch } from '../components/ui.jsx'

const TABS = [['alerts', 'Needs action'], ['all', 'All stock batches'], ['history', 'Cleared']]

export default function Expiry() {
  const { isAdmin } = useAuth()
  const [tab, setTab] = useState('alerts')
  const [act, setAct] = useState(null)   // { b, kind: wholesale | writeoff | date }
  const [f, setF] = useState({})
  const [err, setErr] = useState('')
  const [q, setQ] = useState('')
  const { data, loading, error, reload } = useFetch(() => api('/expiry/', { params: { view: tab } }), [tab])

  const open = (b, kind) => {
    setErr(''); setAct({ b, kind })
    setF({ quantity: b.remaining, amount: kind === 'wholesale' && b.purchase_amount != null ? String(b.purchase_amount) : '', buyer_name: '', buyer_phone: '', note: '', expiry_date: b.expiry_date || '', alert_days: b.alert_days })
  }
  const submit = async (e) => {
    e.preventDefault(); setErr('')
    try {
      if (act.kind === 'date') await api(`/expiry/${act.b.id}/`, { method: 'PATCH', body: { expiry_date: f.expiry_date, alert_days: Number(f.alert_days) } })
      else await api(`/expiry/${act.b.id}/clear/`, { method: 'POST', body: { kind: act.kind, quantity: f.quantity, amount: f.amount || 0, buyer_name: f.buyer_name, buyer_phone: f.buyer_phone, note: f.note } })
      setAct(null); reload()
    } catch (x) { setErr(x.message) }
  }
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  // wholesale price starts at what we paid for the quantity being returned; change it to the agreed price
  const setQty = (e) => {
    const quantity = e.target.value
    const b = act.b
    const amount = act.kind === 'wholesale' && b.unit_cost != null && quantity !== '' ? String(Math.round(Number(quantity) * Number(b.unit_cost) * 100) / 100) : f.amount
    setF({ ...f, quantity, amount })
  }
  const shown = (data || []).filter((x) => (tab === 'history' ? matches(q, x.product_name, x.buyer_name, x.buyer_phone, x.kind) : matches(q, x.product_name, x.pool, x.expiry_date, x.state)))
  const value = (data || []).reduce((s, b) => s + Number(b.value || 0), 0)

  const Row = ({ b }) => (
    <div className="glass p-4 flex flex-wrap items-center gap-x-4 gap-y-3">
      <ProductImg src={b.image} emoji={b.emoji} name={b.product_name} className="h-12 w-12 rounded-xl shrink-0" textSize="text-2xl" />
      <div className="flex-1 min-w-[160px]">
        <p className="font-medium">{b.product_name}</p>
        <p className="text-xs text-slate-400">{b.pool ? `${b.pool} · ` : ''}{b.remaining_text} left · expires {fmtDate(b.expiry_date)}{b.alert_date && ` · alert was ${fmtDate(b.alert_date)}`}</p>
        {b.purchase_amount != null && <p className="text-xs text-gold">Purchase amount {inrFull(b.purchase_amount)} · {inrFull(b.unit_cost)} per {b.unit === 'piece' ? 'piece' : b.unit === 'kg' ? 'kg' : 'litre'}</p>}
      </div>
      <ExpiryBadge state={b.state} days={b.days_left} />
      {isAdmin && (
        <div className="flex gap-2 w-full sm:w-auto">
          {b.state === 'none' && <button className="btn-ghost flex-1" onClick={() => open(b, 'date')}><CalendarPlus size={15} /> Set expiry</button>}
          {b.state !== 'none' && <button className="btn-primary flex-1" onClick={() => open(b, 'wholesale')}><Handshake size={15} /> Sell to wholesale</button>}
          <button className="btn-danger" title="Throw away / write off" onClick={() => open(b, 'writeoff')}><Trash2 size={15} /> <span className="sm:hidden">Write off</span></button>
        </div>
      )}
    </div>
  )

  return (
    <>
      <PageHead title="Expiry alerts" sub="Stock appears here when its alert date arrives, so you can sell it cheaply to a wholesaler / third party before it is wasted." />
      <div className="flex gap-2 mb-4 overflow-x-auto" role="tablist">
        {TABS.map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`${tab === k ? 'btn-primary' : 'btn-ghost'} whitespace-nowrap`}>{l}</button>)}
      </div>
      <SearchBox className="mb-4 max-w-md" value={q} onChange={setQ} placeholder={tab === 'history' ? 'Search product or buyer…' : 'Search product, pack or date…'} />
      <ErrorNote msg={error} />
      {tab === 'alerts' && !!data?.length && (
        <div className="glass p-4 mb-4 flex items-center gap-3 text-sm"><CalendarClock className="text-gold shrink-0" />
          <span><b>{data.length}</b> batch{data.length === 1 ? '' : 'es'} need attention. {value > 0 && <>Cost value at risk: <b className="text-gold">{inrFull(value)}</b>.</>}</span></div>
      )}
      {tab !== 'history' && <div className="space-y-3">{shown.map((b) => <Row key={b.id} b={b} />)}</div>}
      {tab === 'history' && (
        <div className="space-y-3">
          {shown.map((c) => (
            <div key={c.id} className="glass p-4 flex flex-wrap items-center justify-between gap-2 text-sm">
              <div><p className="font-medium">{c.product_name} · {c.quantity_text}</p>
                <p className="text-xs text-slate-400">{c.kind === 'wholesale' ? `Sold to ${c.buyer_name}${c.buyer_phone ? ` (${c.buyer_phone})` : ''}` : 'Written off'} · {fmtDate(c.created_at.slice(0, 10))} · by {c.by}</p></div>
              {c.kind === 'wholesale' ? <Badge kind="delivered">Received {inrFull(c.amount)}</Badge> : <Badge kind="cancelled">Written off</Badge>}
            </div>
          ))}
        </div>
      )}
      {!loading && !shown.length && <div className="glass"><Empty>{q ? 'No match for your search.' : tab === 'alerts' ? 'Nothing is close to expiry. 🎉' : tab === 'all' ? 'No stock on the shelf yet.' : 'Nothing cleared yet.'}</Empty></div>}

      <Modal open={!!act} onClose={() => setAct(null)} title={act ? (act.kind === 'wholesale' ? 'Sell to wholesale' : act.kind === 'writeoff' ? 'Write off stock' : 'Set expiry date') : ''}>
        {act && (
          <form onSubmit={submit} className="space-y-3">
            <ErrorNote msg={err} />
            <p className="text-sm text-slate-400"><b className="text-white">{act.b.product_name}</b> · {act.b.remaining_text} in this batch{act.b.expiry_date && ` · expires ${fmtDate(act.b.expiry_date)}`}</p>
            {act.kind === 'date' ? (
              <>
                <div><label className="label">Expiry date</label><DateField required min={addDays(todayISO(), 1)} value={f.expiry_date} onChange={(v) => setF({ ...f, expiry_date: v })} /></div>
                <div><label className="label">Alert me before (days)</label><input className="input" type="number" min="0" max="365" value={f.alert_days} onChange={set('alert_days')} /></div>
              </>
            ) : (
              <>
                <div><label className="label">Quantity ({act.b.unit === 'piece' ? 'pieces' : act.b.unit === 'kg' ? 'kg' : 'litres'})</label>
                  <input className="input" type="number" step="any" min="0.001" max={act.b.remaining} required value={f.quantity} onChange={setQty} /></div>
                {act.kind === 'wholesale' && (
                  <>
                    {act.b.purchase_amount != null && <p className="text-xs text-gold">We bought this at {inrFull(act.b.unit_cost)} per {act.b.unit === 'piece' ? 'piece' : act.b.unit === 'kg' ? 'kg' : 'litre'}. The amount below starts at that purchase price, change it to the price you agree with the wholesaler.</p>}
                    <div><label className="label">Total amount received (₹)</label><input className="input" type="number" step="0.01" min="0" required placeholder="Price you agreed" value={f.amount} onChange={set('amount')} /></div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div><label className="label">Buyer / shop name</label><input className="input" required value={f.buyer_name} onChange={set('buyer_name')} /></div>
                      <div><label className="label">Buyer phone</label><input className="input" value={f.buyer_phone} onChange={set('buyer_phone')} /></div>
                    </div>
                  </>
                )}
                <div><label className="label">Note (optional)</label><input className="input" value={f.note} onChange={set('note')} /></div>
              </>
            )}
            <button className={act.kind === 'writeoff' ? 'btn-danger w-full' : 'btn-primary w-full'}>{act.kind === 'wholesale' ? 'Record wholesale sale' : act.kind === 'writeoff' ? 'Write off' : 'Save'}</button>
          </form>
        )}
      </Modal>
    </>
  )
}
