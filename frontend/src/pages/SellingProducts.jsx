import { useMemo, useState } from 'react'
import { PackageCheck, Pencil, Store, Trash2 } from 'lucide-react'
import { addDays, api, fmtDate, inrFull, perUnit, todayISO } from '../api'
<<<<<<< HEAD
import { Badge, Empty, ErrorNote, Modal, PageHead, ProductImg, useFetch } from '../components/ui.jsx'
=======
import { Badge, Empty, ErrorNote, Modal, PageHead, useFetch } from '../components/ui.jsx'
>>>>>>> f241df9a5e14a9258f90a9dc5095e9bb1760d9d7
import SearchBox, { matches } from '../components/SearchBox.jsx'
import DateField from '../components/DateField.jsx'

const money = (n) => (Number.isFinite(n) ? String(Math.round(n * 100) / 100) : '')

// Only PURCHASED stock can be put on sale, never more than was purchased. Prices can be edited later when rates change.
export default function SellingProducts() {
  const { data, error, loading, reload } = useFetch(() => api('/selling/'))
  const [tab, setTab] = useState('ready')
  const [q, setQ] = useState('')
  const [f, setF] = useState(null) // { mode: 'add' | 'edit', b, ...fields }
  const [err, setErr] = useState('')

  const hit = (b) => matches(q, b.product_name, b.category, b.pool, b.vendor, b.barcode)
  const ready = useMemo(() => (data || []).filter((b) => Number(b.can_list) > 0 && hit(b)), [data, q])
  const onSale = useMemo(() => (data || []).filter((b) => Number(b.on_sale) > 0 && hit(b)), [data, q])
  const lowCount = (data || []).filter((b) => Number(b.on_sale) > 0 && b.is_low).length

  const priceFields = (b) => ({
    mrp: Number(b.price) > 0 ? String(Number(b.mrp)) : '', price: Number(b.price) > 0 ? String(Number(b.price)) : '',
    online_price: b.online_price && Number(b.price) > 0 ? String(Number(b.online_price)) : '',
  })
  const openAdd = (b) => {
    setErr('')
    setF({ mode: 'add', b, quantity: String(b.can_list), ...priceFields(b), expiry_date: b.expiry_date || '', alert_days: '', low_stock: '', barcode: b.barcode || '' })
  }
  const openEdit = (b) => {
    setErr('')
    setF({ mode: 'edit', b, ...priceFields(b), expiry_date: b.expiry_date || '', alert_days: String(b.alert_days ?? b.default_alert ?? ''), low_stock: String(b.low_stock ?? ''), barcode: b.barcode || '' })
  }
  // margin helper: purchase amount -> counter / online price, MRP a little above
  const margin = (pct) => {
    const cost = Number(f.b.cost || 0)
    const sell = Math.ceil(cost * (1 + pct / 100))
    setF({ ...f, price: money(sell), online_price: money(sell), mrp: money(Math.ceil(sell * 1.1)) })
  }
  const save = async (e) => {
    e.preventDefault(); setErr('')
    const body = { batch: f.b.id, mrp: f.mrp, price: f.price, online_price: f.online_price, expiry_date: f.expiry_date, alert_days: f.alert_days, low_stock: f.low_stock, barcode: f.barcode }
    try {
      if (f.mode === 'add') { await api('/selling/add/', { method: 'POST', body: { ...body, quantity: f.quantity } }); setTab('sale') }
      else await api('/selling/edit/', { method: 'POST', body })
      setF(null); reload()
    } catch (x) { setErr(x.message) }
  }
  const remove = async (b) => {
    if (!confirm(`Take ${b.product_name} (${b.pool}) off sale? The ${b.on_sale} on sale go back to "ready to add". Stock is not lost.`)) return
    try { await api('/selling/remove/', { method: 'POST', body: { batch: b.id, quantity: b.on_sale } }); reload() } catch (x) { alert(x.message) }
  }

  const b = f?.b
  const cost = Number(b?.cost || 0)
  const profit = f && f.price ? Number(f.price) - cost : null
  const unitWord = b ? (b.is_pack ? 'packets' : perUnit(b.unit)) : ''
  const baseUnit = b ? (b.unit === 'piece' ? 'pieces' : b.unit === 'kg' ? 'kg' : 'litres') : ''

  return (
    <>
      <PageHead title="Selling products" sub="Put purchased stock on sale. You can never add more than you purchased. Edit prices here whenever rates change." />
      <ErrorNote msg={!f ? error : ''} />
      <div className="flex flex-wrap gap-2 mb-3" role="tablist">
        {[['ready', `Purchased · ready to add (${(data || []).filter((x) => Number(x.can_list) > 0).length})`], ['sale', `On sale (${(data || []).filter((x) => Number(x.on_sale) > 0).length})`]].map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={tab === k ? 'btn-primary' : 'btn-ghost'}>{l}</button>
        ))}
        {lowCount > 0 && <Badge kind="cancelled">{lowCount} low stock</Badge>}
      </div>
      <SearchBox className="mb-4 max-w-md" value={q} onChange={setQ} placeholder="Search product, category, vendor or barcode…" />

      {tab === 'ready' && (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
<<<<<<< HEAD
          {ready.map((x, i) => (
            <div key={x.id} className="glass lift p-4 space-y-3 fade-up" style={{ animationDelay: `${Math.min(i, 8) * 45}ms` }}>
              <div className="flex justify-between gap-2">
                <ProductImg src={x.image} emoji={x.emoji} name={x.product_name} className="h-12 w-12 rounded-xl shrink-0" textSize="text-xl" />
                <div className="min-w-0 flex-1"><p className="font-medium truncate">{x.product_name}</p><p className="text-xs text-slate-400">{x.category} · {x.pool}</p></div>
=======
          {ready.map((x) => (
            <div key={x.id} className="glass p-4 space-y-3">
              <div className="flex justify-between gap-2">
                <div className="min-w-0"><p className="font-medium truncate">{x.product_name}</p><p className="text-xs text-slate-400">{x.category} · {x.pool}</p></div>
>>>>>>> f241df9a5e14a9258f90a9dc5095e9bb1760d9d7
                <Badge kind="pending">{x.can_list} {x.is_pack ? 'packets' : perUnit(x.unit)} to add</Badge>
              </div>
              <div className="grid grid-cols-2 gap-2 text-sm">
                <div className="rounded-xl bg-white/5 px-3 py-2"><p className="text-xs text-slate-400">Purchased</p>{x.received} {x.is_pack ? 'packets' : perUnit(x.unit)}</div>
                <div className="rounded-xl bg-white/5 px-3 py-2"><p className="text-xs text-slate-400">Purchase price</p>{x.cost != null ? `${inrFull(x.cost)} / ${x.is_pack ? 'packet' : perUnit(x.unit)}` : '—'}</div>
              </div>
              <p className="text-xs text-slate-500">{x.vendor ? `${x.vendor} · ` : ''}Expiry {fmtDate(x.expiry_date)}</p>
              <button className="btn-primary w-full" onClick={() => openAdd(x)}><Store size={16} /> Add to selling</button>
            </div>
          ))}
          {!loading && !ready.length && <div className="glass md:col-span-2 xl:col-span-3"><Empty>{q ? 'No match for your search.' : 'Nothing waiting. Record a purchase first, then it appears here.'}</Empty></div>}
        </div>
      )}

      {tab === 'sale' && (
        <div className="glass overflow-x-auto">
          <table className="w-full min-w-[980px]">
            <thead><tr className="border-b border-white/10"><th className="th">Product</th><th className="th">Type</th><th className="th">On sale</th><th className="th">MRP</th><th className="th">Counter</th><th className="th">Online</th><th className="th">Low stock at</th><th className="th">Expiry</th><th className="th" /></tr></thead>
            <tbody>
              {onSale.map((x) => (
                <tr key={x.id} className="border-b border-white/5">
<<<<<<< HEAD
                  <td className="td font-medium"><span className="inline-flex items-center gap-2"><ProductImg src={x.image} emoji={x.emoji} name={x.product_name} className="h-9 w-9 rounded-lg" textSize="text-base" />{x.product_name}</span>{x.is_low && <span className="ml-2"><Badge kind="cancelled">Low stock</Badge></span>}</td>
=======
                  <td className="td font-medium">{x.product_name}{x.is_low && <span className="ml-2"><Badge kind="cancelled">Low stock</Badge></span>}</td>
>>>>>>> f241df9a5e14a9258f90a9dc5095e9bb1760d9d7
                  <td className="td text-slate-400">{x.pool}</td>
                  <td className="td">{x.on_sale} <span className="text-slate-500">/ {x.received}</span></td>
                  <td className="td">{inrFull(x.mrp)}</td><td className="td">{inrFull(x.price)}</td><td className="td">{inrFull(x.online_price ?? x.price)}</td>
                  <td className="td text-slate-400">{x.low_stock} {x.unit === 'piece' ? 'pcs' : x.unit === 'kg' ? 'kg' : 'L'}</td>
                  <td className="td">{fmtDate(x.expiry_date)}</td>
                  <td className="td text-right whitespace-nowrap">
                    {Number(x.can_list) > 0 && <button className="btn-ghost !py-1 mr-1" onClick={() => openAdd(x)}>Add more</button>}
                    <button className="btn-ghost !p-2 mr-1" aria-label={`Edit ${x.product_name}`} onClick={() => openEdit(x)}><Pencil size={14} /></button>
                    <button className="btn-danger !p-2" aria-label={`Remove ${x.product_name} from sale`} onClick={() => remove(x)}><Trash2 size={14} /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!loading && !onSale.length && <Empty>{q ? 'No match for your search.' : 'Nothing on sale yet.'}</Empty>}
        </div>
      )}

      <Modal open={!!f} onClose={() => setF(null)} title={b ? `${f.mode === 'add' ? 'Add to selling' : 'Edit'}: ${b.product_name}` : ''} wide>
        {f && (
          <form onSubmit={save} className="space-y-3">
            <ErrorNote msg={err} />
            <div className="rounded-xl border border-accent/25 bg-accent/[0.05] p-3 text-sm grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div><p className="text-xs text-slate-400">Type</p>{b.pool}</div>
              <div><p className="text-xs text-slate-400">Purchased</p>{b.received} {unitWord}</div>
              <div><p className="text-xs text-slate-400">{f.mode === 'add' ? 'Can still add' : 'On sale now'}</p><b className="text-neon">{f.mode === 'add' ? b.can_list : b.on_sale} {unitWord}</b></div>
              <div><p className="text-xs text-slate-400">Purchase price</p><b className="text-gold">{b.cost != null ? `${inrFull(b.cost)} / ${b.is_pack ? 'packet' : perUnit(b.unit)}` : '—'}</b></div>
            </div>
            {f.mode === 'add' && (
              <div><label className="label" htmlFor="sq">How many {unitWord} to sell? (max {b.can_list})</label>
                <input id="sq" className="input" type="number" required min="0" step={b.is_pack || b.unit === 'piece' ? '1' : 'any'} value={f.quantity} onChange={(e) => setF({ ...f, quantity: e.target.value })} /></div>
            )}

            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">Quick margin on purchase price:
              {[10, 20, 30].map((p) => <button key={p} type="button" className="btn-ghost !py-1 !px-2.5 text-xs" onClick={() => margin(p)}>+{p}%</button>)}</div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div><label className="label" htmlFor="sm">MRP ₹ {b.is_pack ? 'per packet' : `per ${perUnit(b.unit)}`}</label><input id="sm" className="input" type="number" required min="0.01" step="0.01" value={f.mrp} onChange={(e) => setF({ ...f, mrp: e.target.value })} /></div>
              <div><label className="label" htmlFor="sp">Counter price ₹</label><input id="sp" className="input" type="number" required min="0.01" step="0.01" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} /></div>
              <div><label className="label" htmlFor="so">Online price ₹</label><input id="so" className="input" type="number" min="0.01" step="0.01" placeholder="same as counter" value={f.online_price} onChange={(e) => setF({ ...f, online_price: e.target.value })} /></div>
            </div>
            {profit != null && <p className={`text-xs ${profit >= 0 ? 'text-neon' : 'text-red-300'}`}>{profit >= 0 ? 'Profit' : 'Loss'} at the counter: {inrFull(Math.abs(profit))} per {b.is_pack ? 'packet' : perUnit(b.unit)}</p>}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div><label className="label" htmlFor="sl">Low stock alert at ({baseUnit}) <span className="text-red-300">*</span></label>
                <input id="sl" className="input" type="number" required min="0" step="any" placeholder={b.is_pack ? `e.g. ${Number(b.size) * 3} (= 3 packets)` : 'e.g. 10'} value={f.low_stock} onChange={(e) => setF({ ...f, low_stock: e.target.value })} />
                <p className="text-xs text-slate-500 mt-1">You get a low stock alert when the total on-sale stock of this product (packs + loose) falls to this level.</p></div>
              <div><label className="label" htmlFor="sa">Default expiry alert (days) <span className="text-red-300">*</span></label><input id="sa" className="input" type="number" required min="0" max="365" placeholder="e.g. 10" value={f.alert_days} onChange={(e) => setF({ ...f, alert_days: e.target.value })} /></div>
              <div><label className="label" htmlFor="se">Expiry date (type or pick)</label><DateField id="se" required min={addDays(todayISO(), 1)} value={f.expiry_date} onChange={(v) => setF({ ...f, expiry_date: v })} /></div>
              <div><label className="label" htmlFor="sb">Barcode</label><input id="sb" className="input" placeholder="auto-generated if empty" value={f.barcode} onChange={(e) => setF({ ...f, barcode: e.target.value })} /></div>
            </div>
            {f.expiry_date && f.alert_days !== '' && <p className="text-xs text-slate-400">Dashboard alert on <b className="text-gold">{fmtDate(addDays(f.expiry_date, -Number(f.alert_days)))}</b></p>}
            <button className="btn-primary w-full"><PackageCheck size={16} /> {f.mode === 'add' ? 'Add to selling' : 'Save changes'}</button>
          </form>
        )}
      </Modal>
    </>
  )
}
