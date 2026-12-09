import { useMemo, useState } from 'react'
import SearchBox, { matches } from '../components/SearchBox.jsx'
import DateField from '../components/DateField.jsx'
import { Plus, Trash2, Wallet, Truck, Receipt, Eye, Pencil } from 'lucide-react'
import { addDays, api, fmtDate, fmtQty, inrFull, perUnit, todayISO } from '../api'
import { Badge, Empty, ErrorNote, Modal, PageHead, UnitQty, useFetch } from '../components/ui.jsx'

const METHODS = [['cash', 'Cash'], ['upi', 'UPI'], ['bank', 'Bank transfer'], ['cheque', 'Cheque']]
const blankRow = () => ({ product: '', mode: '', unit: '', pack_size: '', quantity: '', unit_cost: '', expiry_date: '', barcode: '' })
const blankVendor = { name: '', phone: '', address: '', category: '' }

function Stat({ icon: Icon, label, value, tone = 'text-white' }) {
  return (
    <div className="glass p-4">
      <p className="text-xs text-slate-400 flex items-center gap-2"><Icon size={14} /> {label}</p>
      <p className={`text-2xl font-semibold mt-2 ${tone}`}>{value}</p>
    </div>
  )
}

export default function Purchases() {
  const [tab, setTab] = useState('vendors')
  const [q, setQ] = useState('')
  const [err, setErr] = useState('')
  const vendors = useFetch(() => api('/vendors/'))
  const purchases = useFetch(() => api('/purchases/'))
  const cats = useFetch(() => api('/categories/'))
  const products = useFetch(() => api('/products/', { params: { all: 1 } }))

  const [vForm, setVForm] = useState(null)
  const [pay, setPay] = useState(null)
  const [ledger, setLedger] = useState(null)
  const [pForm, setPForm] = useState(null)

  const reloadAll = () => { vendors.reload(); purchases.reload(); products.reload() }

  const totals = useMemo(() => {
    const v = vendors.data || []
    const sum = (k) => v.reduce((s, x) => s + Number(x[k]), 0)
    return { bought: sum('total_purchased'), paid: sum('total_paid'), due: sum('balance') }
  }, [vendors.data])

  // ----- vendor -----
  const saveVendor = async (e) => {
    e.preventDefault(); setErr('')
    try {
      const body = { ...vForm, category: vForm.category || null }
      await api(vForm.id ? `/vendors/${vForm.id}/` : '/vendors/', { method: vForm.id ? 'PATCH' : 'POST', body })
      setVForm(null); vendors.reload()
    } catch (x) { setErr(x.message) }
  }
  const removeVendor = async (v) => {
    if (!confirm(`Remove ${v.name}? Past purchases stay in the records.`)) return
    await api(`/vendors/${v.id}/`, { method: 'DELETE' }); vendors.reload()
  }

  // ----- payment -----
  const savePay = async (e) => {
    e.preventDefault(); setErr('')
    try {
      await api(`/vendors/${pay.id}/pay/`, { method: 'POST', body: { amount: pay.amount, payment_method: pay.method, note: pay.note } })
      setPay(null); reloadAll()
      if (ledger) openLedger(ledger.vendor)
    } catch (x) { setErr(x.message) }
  }

  const openLedger = async (v) => {
    setErr('')
    try { setLedger(await api(`/vendors/${v.id}/ledger/`)) } catch (x) { setErr(x.message) }
  }

  // ----- purchase -----
  const vendorOf = (id) => vendors.data?.find((v) => String(v.id) === String(id))
  const productsFor = (vendorId) => {
    const v = vendorOf(vendorId)
    return (products.data?.results || []).filter((p) => !v?.category || p.category === v.category)
  }
  const newPurchase = (vendorId = '') => {
    setErr('')
    if (!vendors.data?.length) return setErr('Add a vendor first.')
    setPForm({ vendor: vendorId || vendors.data[0].id, items: [blankRow()], paid: '', payment_method: 'cash', note: '' })
  }
  const setItem = (i, k, val) => setPForm((f) => ({ ...f, items: f.items.map((it, j) => (j === i ? { ...it, [k]: val } : it)) }))
  const pickProduct = (i, id) => setPForm((f) => ({ ...f, items: f.items.map((it, j) => (j === i ? { ...blankRow(), product: id, unit: prodOf(id)?.unit || 'piece' } : it)) }))
  const prodOf = (id) => (products.data?.results || []).find((p) => String(p.id) === String(id))
  const unitOf = (it) => it.unit || prodOf(it.product)?.unit || 'piece'
  const unitLocked = (p) => !!p && (Number(p.stock) > 0 || p.is_listed)  // unit is fixed after the first purchase
  const formTotal = (pForm?.items || []).reduce((s, it) => s + (Number(it.quantity) || 0) * (Number(it.unit_cost) || 0), 0)
  const savePurchase = async (e) => {
    e.preventDefault(); setErr('')
    try {
      const items = pForm.items.filter((i) => i.product).map((i) => ({ product: i.product, pack: null, pack_size: i.mode === 'pack' ? i.pack_size : null, unit: unitOf(i), quantity: i.quantity, unit_cost: i.unit_cost, expiry_date: i.expiry_date, barcode: i.barcode }))
      await api('/purchases/', { method: 'POST', body: { ...pForm, items } })
      setPForm(null); reloadAll(); setTab('purchases')
    } catch (x) { setErr(x.message) }
  }

  return (
    <>
      <PageHead title="Purchases & vendors" sub="Buy stock from vendors, track what you paid and what is still due.">
        <button className="btn-ghost" onClick={() => { setErr(''); setVForm({ ...blankVendor }) }}><Plus size={16} /> Add vendor</button>
        <button className="btn-primary" onClick={() => newPurchase()}><Plus size={16} /> Add purchase</button>
      </PageHead>

      <div className="grid gap-3 grid-cols-1 sm:grid-cols-3 mb-6">
        <Stat icon={Receipt} label="Total purchased" value={inrFull(totals.bought)} />
        <Stat icon={Wallet} label="Total paid" value={inrFull(totals.paid)} tone="text-neon" />
        <Stat icon={Truck} label="Balance to pay" value={inrFull(totals.due)} tone={totals.due > 0 ? 'text-gold' : 'text-neon'} />
      </div>

      <ErrorNote msg={!vForm && !pay && !pForm ? err || vendors.error || purchases.error : ''} />

      <div className="flex gap-2 mb-4" role="tablist">
        {[['vendors', 'Vendors'], ['purchases', 'Purchase history']].map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
            className={tab === k ? 'btn-primary' : 'btn-ghost'}>{l}</button>
        ))}
      </div>
      <SearchBox className="mb-4 max-w-md" value={q} onChange={setQ} placeholder={tab === 'vendors' ? 'Search vendor, phone or category…' : 'Search by vendor, product or bill no…'} />

      {tab === 'vendors' && (
        <>
        <div className="md:hidden space-y-3">
          {(vendors.data || []).filter((v) => matches(q, v.name, v.phone, v.category_name)).map((v) => (
            <div key={v.id} className="glass p-4">
              <div className="flex justify-between gap-2"><div className="min-w-0"><p className="font-medium truncate">{v.name}</p><p className="text-xs text-slate-500">{v.category_name || 'Anything'} · {v.phone || 'no phone'}</p></div>
                {Number(v.balance) > 0 ? <Badge kind="pending">Due {inrFull(v.balance)}</Badge> : <Badge kind="delivered">Settled</Badge>}</div>
              <div className="grid grid-cols-2 gap-2 mt-3 text-sm">
                <div className="rounded-xl bg-white/5 px-3 py-2"><p className="text-xs text-slate-400">Purchased</p>{inrFull(v.total_purchased)}</div>
                <div className="rounded-xl bg-white/5 px-3 py-2"><p className="text-xs text-slate-400">Paid</p><span className="text-neon">{inrFull(v.total_paid)}</span></div>
              </div>
              <div className="grid grid-cols-4 gap-2 mt-3">
                <button className="btn-ghost" aria-label="Buy from this vendor" onClick={() => newPurchase(v.id)}><Plus size={16} /></button>
                <button className="btn-ghost" aria-label="Pay vendor" disabled={Number(v.balance) <= 0} onClick={() => { setErr(''); setPay({ id: v.id, name: v.name, balance: v.balance, amount: v.balance, method: 'cash', note: '' }) }}><Wallet size={16} /></button>
                <button className="btn-ghost" aria-label="Bills and payments" onClick={() => openLedger(v)}><Eye size={16} /></button>
                <button className="btn-ghost" aria-label="Edit vendor" onClick={() => { setErr(''); setVForm({ ...v, category: v.category || '' }) }}><Pencil size={16} /></button>
              </div>
            </div>
          ))}
          {!vendors.loading && !vendors.data?.length && <div className="glass"><Empty>No vendors yet. Tap “Add vendor”.</Empty></div>}
        </div>
        <div className="glass overflow-x-auto hidden md:block">
          <table className="w-full min-w-[760px]">
            <thead><tr className="border-b border-white/10">
              <th className="th">Vendor</th><th className="th">Supplies</th>
              <th className="th text-right">Purchased</th><th className="th text-right">Paid</th><th className="th text-right">Balance</th><th className="th" />
            </tr></thead>
            <tbody>
              {(vendors.data || []).filter((v) => matches(q, v.name, v.phone, v.category_name)).map((v) => (
                <tr key={v.id} className="border-b border-white/5 hover:bg-white/[0.02]">
                  <td className="td"><p className="font-medium">{v.name}</p><p className="text-xs text-slate-500">{v.phone || '—'}</p></td>
                  <td className="td text-slate-400">{v.category_name || 'Anything'}</td>
                  <td className="td text-right">{inrFull(v.total_purchased)}</td>
                  <td className="td text-right text-neon">{inrFull(v.total_paid)}</td>
                  <td className={`td text-right font-medium ${Number(v.balance) > 0 ? 'text-gold' : 'text-slate-400'}`}>{inrFull(v.balance)}</td>
                  <td className="td">
                    <div className="flex justify-end gap-1">
                      <button className="btn-ghost !px-2.5" title="Buy from this vendor" onClick={() => newPurchase(v.id)}><Plus size={15} /></button>
                      <button className="btn-ghost !px-2.5" title="Pay vendor" disabled={Number(v.balance) <= 0} onClick={() => { setErr(''); setPay({ id: v.id, name: v.name, balance: v.balance, amount: v.balance, method: 'cash', note: '' }) }}><Wallet size={15} /></button>
                      <button className="btn-ghost !px-2.5" title="Bills and payments" onClick={() => openLedger(v)}><Eye size={15} /></button>
                      <button className="btn-ghost !px-2.5" title="Edit" onClick={() => { setErr(''); setVForm({ ...v, category: v.category || '' }) }}><Pencil size={15} /></button>
                      <button className="btn-danger !px-2.5" title="Remove" onClick={() => removeVendor(v)}><Trash2 size={15} /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!vendors.loading && !vendors.data?.length && <Empty>No vendors yet. Click “Add vendor”, for example a vegetable supplier.</Empty>}
        </div>
        </>
      )}

      {tab === 'purchases' && (
        <div className="space-y-3">
          {(purchases.data?.results || []).filter((p) => matches(q, p.vendor_name, p.id, ...p.items.map((i) => i.product_name))).map((p) => (
            <div key={p.id} className="glass p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div><p className="font-medium">Purchase #{p.id} · {p.vendor_name}</p><p className="text-xs text-slate-500">{fmtDate(p.created_at)}{p.note ? ` · ${p.note}` : ''}</p></div>
                <div className="text-right text-sm">
                  <p>Total {inrFull(p.total_amount)}</p>
                  <p>{Number(p.balance) > 0 ? <Badge kind="pending">Due {inrFull(p.balance)}</Badge> : <Badge kind="delivered">Paid</Badge>}</p>
                </div>
              </div>
              <div className="mt-3 text-sm text-slate-400 divide-y divide-white/5">
                {p.items.map((i) => (
                  <div key={i.id} className="flex justify-between gap-3 py-1.5">
                    <span>{i.product_name} · {i.qty_text}<span className="block text-xs text-slate-500">{i.expiry_date ? `Expires ${fmtDate(i.expiry_date)} · alert ${i.alert_days} days before` : 'No expiry recorded'}</span></span><span>{inrFull(i.line_total)}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
          {!purchases.loading && !purchases.data?.results.length && <div className="glass"><Empty>No purchases yet.</Empty></div>}
        </div>
      )}

      {/* Add / edit vendor */}
      <Modal open={!!vForm} onClose={() => setVForm(null)} title={vForm?.id ? 'Edit vendor' : 'Add vendor'}>
        {vForm && (
          <form onSubmit={saveVendor} className="space-y-3">
            <ErrorNote msg={err} />
            <div><label className="label">Vendor name</label><input className="input" required value={vForm.name} onChange={(e) => setVForm({ ...vForm, name: e.target.value })} /></div>
            <div><label className="label">Supplies (category)</label>
              <select className="input" value={vForm.category} onChange={(e) => setVForm({ ...vForm, category: e.target.value })}>
                <option value="">Anything</option>
                {cats.data?.map((c) => <option key={c.id} value={c.id}>{c.emoji} {c.category_name}</option>)}
              </select>
              <p className="text-xs text-slate-500 mt-1">A vegetable vendor only shows vegetable products when you buy from them.</p></div>
            <div><label className="label">Phone</label><input className="input" value={vForm.phone} onChange={(e) => setVForm({ ...vForm, phone: e.target.value })} /></div>
            <div><label className="label">Address</label><input className="input" value={vForm.address} onChange={(e) => setVForm({ ...vForm, address: e.target.value })} /></div>
            <button className="btn-primary w-full">Save vendor</button>
          </form>
        )}
      </Modal>

      {/* Pay vendor */}
      <Modal open={!!pay} onClose={() => setPay(null)} title={`Pay ${pay?.name}`}>
        {pay && (
          <form onSubmit={savePay} className="space-y-3">
            <ErrorNote msg={err} />
            <p className="text-sm text-slate-400">Balance to pay: <span className="text-gold">{inrFull(pay.balance)}</span></p>
            <div><label className="label">Amount (₹)</label><input className="input" type="number" step="0.01" min="0.01" max={pay.balance} required autoFocus value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value })} /></div>
            <div><label className="label">Method</label>
              <select className="input" value={pay.method} onChange={(e) => setPay({ ...pay, method: e.target.value })}>{METHODS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
            <div><label className="label">Note (optional)</label><input className="input" value={pay.note} onChange={(e) => setPay({ ...pay, note: e.target.value })} /></div>
            <button className="btn-primary w-full">Record payment</button>
          </form>
        )}
      </Modal>

      {/* Vendor ledger */}
      <Modal open={!!ledger} onClose={() => setLedger(null)} title={ledger ? `${ledger.vendor.name}: bills & payments` : ''}>
        {ledger && (
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div><p className="text-xs text-slate-400">Purchased</p><p className="font-semibold">{inrFull(ledger.vendor.total_purchased)}</p></div>
              <div><p className="text-xs text-slate-400">Paid</p><p className="font-semibold text-neon">{inrFull(ledger.vendor.total_paid)}</p></div>
              <div><p className="text-xs text-slate-400">Balance</p><p className="font-semibold text-gold">{inrFull(ledger.vendor.balance)}</p></div>
            </div>
            <div>
              <p className="label">Purchases</p>
              {ledger.purchases.map((p) => <div key={p.id} className="flex justify-between py-1.5 border-b border-white/5"><span>#{p.id} · {fmtDate(p.created_at)}</span><span>{inrFull(p.total_amount)}</span></div>)}
              {!ledger.purchases.length && <p className="text-slate-500">None yet.</p>}
            </div>
            <div>
              <p className="label">Payments</p>
              {ledger.payments.map((p) => <div key={p.id} className="flex justify-between py-1.5 border-b border-white/5"><span>{fmtDate(p.created_at)} · {p.payment_method}</span><span className="text-neon">{inrFull(p.amount)}</span></div>)}
              {!ledger.payments.length && <p className="text-slate-500">None yet.</p>}
            </div>
          </div>
        )}
      </Modal>

      {/* Add purchase */}
      <Modal open={!!pForm} onClose={() => setPForm(null)} title="Add purchase" wide>
        {pForm && (
          <form onSubmit={savePurchase} className="space-y-3">
            <ErrorNote msg={err} />
            <div><label className="label">Vendor</label>
              <select className="input" value={pForm.vendor} onChange={(e) => setPForm({ ...pForm, vendor: e.target.value, items: [blankRow()] })}>
                {vendors.data?.map((v) => <option key={v.id} value={v.id}>{v.name}{v.category_name ? ` (${v.category_name})` : ''}</option>)}
              </select></div>

            <div className="space-y-3">
              {pForm.items.map((it, i) => {
                const prod = prodOf(it.product)
                const unit = unitOf(it)
                const isPack = it.mode === 'pack'
                const ready = it.product && it.mode
                return (
                  <div key={i} className="rounded-xl border border-white/10 bg-white/[0.02] p-3 space-y-2">
                    <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_32px] gap-2 items-end">
                      <div><label className="label">Product (from this vendor's category)</label>
                        <select className="input" required value={it.product} onChange={(e) => pickProduct(i, e.target.value)} aria-label="Product">
                          <option value="">Select product</option>
                          {productsFor(pForm.vendor).map((p) => <option key={p.id} value={p.id}>{p.product_name}</option>)}
                        </select></div>
                      <div><label className="label">How did you buy it?</label>
                        <select className="input" required disabled={!prod} value={it.mode} onChange={(e) => setItem(i, 'mode', e.target.value)} aria-label="Pack or loose">
                          <option value="">Choose…</option>
                          <option value="pack">Packed (bag / bottle / box / packet)</option>
                          <option value="loose">Loose (by {perUnit(unit)})</option>
                        </select></div>
                      <button type="button" className="btn-danger !p-2" aria-label="Remove row" disabled={pForm.items.length === 1} onClick={() => setPForm({ ...pForm, items: pForm.items.filter((_, j) => j !== i) })}><Trash2 size={14} /></button>
                    </div>
                    {ready && (
                      <>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <div><label className="label" htmlFor={`pu${i}`}>Unit</label>
                            <select id={`pu${i}`} className="input" disabled={unitLocked(prod)} value={unit} onChange={(e) => setItem(i, 'unit', e.target.value)}>
                              {[['kg', 'kg (weight)'], ['l', 'litre (liquid)'], ['piece', 'piece / packet']].map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                            </select></div>
                          {isPack && (
                            <div><label className="label" htmlFor={`ps${i}`}>One pack contains ({perUnit(unit)})</label>
                              <input id={`ps${i}`} className="input" type="number" min="0.001" step="any" required placeholder={unit === 'l' ? 'e.g. 1 for a 1 litre bottle' : unit === 'kg' ? 'e.g. 10 for a 10 kg bag' : 'e.g. 4 for a box of 4'} value={it.pack_size} onChange={(e) => setItem(i, 'pack_size', e.target.value)} />
                              {!!prod?.packs?.length && <div className="flex flex-wrap gap-1.5 mt-1.5">{prod.packs.map((k) => <button key={k.id} type="button" className="btn-ghost !py-1 !px-2.5 text-xs" onClick={() => setItem(i, 'pack_size', String(Number(k.size)))}>{k.label}</button>)}</div>}
                            </div>
                          )}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <div><label className="label">{isPack ? `How many packs${it.pack_size ? ` of ${fmtQty(it.pack_size, unit)}` : ''}` : 'Loose quantity'}</label>
                            {isPack ? <input className="input" type="number" min="1" step="1" required value={it.quantity} onChange={(e) => setItem(i, 'quantity', e.target.value)} aria-label="Packs" />
                              : <UnitQty unit={unit} required value={it.quantity} onChange={(v) => setItem(i, 'quantity', v)} />}</div>
                          <div><label className="label">Purchase price ₹ {isPack ? 'per pack' : `per ${perUnit(unit)}`}</label>
                            <input className="input" type="number" min="0" step="0.01" required value={it.unit_cost} onChange={(e) => setItem(i, 'unit_cost', e.target.value)} aria-label="Purchase price" /></div>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <div><label className="label">Expiry date <span className="text-red-300">*</span> (type or pick)</label>
                            <DateField required min={addDays(todayISO(), 1)} value={it.expiry_date} onChange={(v) => setItem(i, 'expiry_date', v)} /></div>
                          <div><label className="label">Barcode (optional)</label>
                            <input className="input" placeholder="Scan, or leave blank to auto-generate" value={it.barcode} onChange={(e) => setItem(i, 'barcode', e.target.value)} /></div>
                        </div>
                        <p className="text-xs text-slate-400 text-right">Line total <b className="text-white">{inrFull((Number(it.quantity) || 0) * (Number(it.unit_cost) || 0))}</b></p>
                      </>
                    )}
                  </div>
                )
              })}
              <button type="button" className="btn-ghost" onClick={() => setPForm({ ...pForm, items: [...pForm.items, blankRow()] })}><Plus size={14} /> Add another item</button>
              {!productsFor(pForm.vendor).length && <p className="text-xs text-amber-300">No products in this vendor’s category yet. Add the product on the Our products page first.</p>}
            </div>

            <div className="flex justify-between text-lg font-semibold border-t border-white/10 pt-3"><span>Total</span><span className="text-gold">{inrFull(formTotal)}</span></div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="label">Paid now (₹)</label><input className="input" type="number" min="0" step="0.01" max={formTotal || undefined} placeholder="0 = pay later" value={pForm.paid} onChange={(e) => setPForm({ ...pForm, paid: e.target.value })} /></div>
              <div><label className="label">Method</label>
                <select className="input" value={pForm.payment_method} onChange={(e) => setPForm({ ...pForm, payment_method: e.target.value })}>{METHODS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
            </div>
            <p className="text-sm text-slate-400">Balance: <span className="text-gold">{inrFull(Math.max(formTotal - (Number(pForm.paid) || 0), 0))}</span></p>
            <div><label className="label">Note (optional)</label><input className="input" value={pForm.note} onChange={(e) => setPForm({ ...pForm, note: e.target.value })} /></div>
            <button className="btn-primary w-full">Save purchase and add stock</button>
          </form>
        )}
      </Modal>
    </>
  )
}
