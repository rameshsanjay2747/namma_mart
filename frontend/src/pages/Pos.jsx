import { useEffect, useMemo, useRef, useState } from 'react'
import { Minus, Plus, ScanLine, Trash2 } from 'lucide-react'
import { api, fmtQty, inrFull, inrP, perUnit } from '../api'
import { Empty, ErrorNote, Modal, PageHead, ProductImg, useFetch } from '../components/ui.jsx'
import { ReceiptModal } from '../components/Receipt.jsx'

const r2 = (n) => Math.round(n * 100) / 100
const CHIPS = { kg: [[0.1, '100 g'], [0.25, '250 g'], [0.5, '500 g'], [1, '1 kg'], [2, '2 kg']], l: [[0.1, '100 ml'], [0.25, '250 ml'], [0.5, '500 ml'], [1, '1 L'], [2, '2 L']] }

// every way a counter customer can buy this product: sealed packs, and loose
const optionsOf = (p) => [
  ...p.packs.map((k) => ({ key: `p${k.id}`, pack: k.id, label: k.label, size: Number(k.size), price: Number(k.price), mrp: Number(k.mrp || k.price), loose: false, step: 1, avail: Number(p.pack_stock?.[k.id] ?? 0) * Number(k.size) })),
  ...(p.loose_enabled ? [{ key: 'loose', pack: null, label: 'Loose', size: 1, price: Number(p.price), mrp: Number(p.mrp || p.price), loose: true, step: Number(p.loose_step), avail: Number(p.loose_available ?? 0) }] : []),
]

export default function Pos() {
  const [search, setSearch] = useState('')
  const [cart, setCart] = useState([])
  const [method, setMethod] = useState('cash')
  const [err, setErr] = useState('')
  const [bill, setBill] = useState(null)
  const [busy, setBusy] = useState(false)
  const [phone, setPhone] = useState('')
  const [custName, setCustName] = useState('')
  const [paidInput, setPaidInput] = useState('')     // empty = customer pays everything
  const [finalInput, setFinalInput] = useState('')   // "make it 600": the discount is worked out from this
  const [pick, setPick] = useState(null)             // product whose options are open
  const [looseAmt, setLooseAmt] = useState('')
  const phoneOk = /^\d{10}$/.test(phone)
  const searchRef = useRef()
  const { data, reload } = useFetch(() => api('/products/', { params: { search } }), [search])
  const shop = useFetch(() => api('/shop/info/'))

  useEffect(() => {
    if (!phoneOk) return
    let live = true
    api('/customers/', { params: { search: phone, type: 'offline' } })
      .then((r) => { const c = r.results.find((x) => x.phone === phone); if (live && c && c.customer_name !== 'Walk-in customer') setCustName((n) => n || c.customer_name) })
      .catch(() => {})
    return () => { live = false }
  }, [phone, phoneOk])

  const subtotal = useMemo(() => r2(cart.reduce((s, i) => s + i.price * i.qty, 0)), [cart])
  const mrpTotal = useMemo(() => r2(cart.reduce((s, i) => s + Math.max(i.mrp, i.price) * i.qty, 0)), [cart])
  const finalNum = finalInput === '' ? subtotal : Number(finalInput)
  const discount = r2(subtotal - finalNum)
  const discountBad = !Number.isFinite(finalNum) || discount < 0 || finalNum < 0
  const total = discountBad ? subtotal : finalNum
  const paid = paidInput === '' ? total : Number(paidInput)
  const due = Math.max(r2(total - (Number.isFinite(paid) ? paid : 0)), 0)
  const paidBad = !Number.isFinite(paid) || paid < 0 || paid > total
  const saved = Math.max(r2(mrpTotal - total), 0)
  const rounds = [...new Set([10, 50, 100].map((m) => Math.floor(subtotal / m) * m))].filter((v) => v > 0 && v < subtotal)

  
  // loose and every box type are separate stock pools: each line is limited to what was purchased for THAT pool
  const addLine = (p, o, qty) => {
    setErr('')
    const key = `${p.id}:${o.key}`
    setCart((c) => {
      const have = c.find((i) => i.key === key)
      const q = r2((have?.qty || 0) + qty)
      if (o.avail <= 0) { setErr(`${p.product_name} (${o.label}) is out of stock.`); return c }
      if (q * o.size > o.avail + 1e-9) {
        setErr(o.loose ? `Only ${fmtQty(o.avail, p.unit)} loose purchased for ${p.product_name}. You cannot bill more than purchased.`
                       : `Only ${Math.floor(o.avail / o.size)} box (${o.label}) purchased for ${p.product_name}. You cannot bill more than purchased.`)
        return c
      }
      const line = { key, product: p.id, pack: o.pack, name: p.product_name, label: o.label, unit: p.unit, loose: o.loose, price: o.price, mrp: o.mrp, size: o.size, step: o.step, qty: q, avail: o.avail }
      return have ? c.map((i) => (i.key === key ? line : i)) : [...c, line]
    })
  }
  const choose = (p) => {
    const opts = optionsOf(p)
    if (opts.length === 1 && !(opts[0].loose && p.unit !== 'piece')) addLine(p, opts[0], 1)
    else { setLooseAmt(''); setPick(p) }
  }
  const step = (key, dir) => setCart((c) => c.map((i) => {
    if (i.key !== key) return i
    const q = r2(i.qty + dir * i.step)
    if (q <= 0) return null
    if (dir > 0 && q * i.size > i.avail + 1e-9) { setErr(i.loose ? `Only ${fmtQty(i.avail, i.unit)} loose purchased for ${i.name}.` : `Only ${Math.floor(i.avail / i.size)} box (${i.label}) purchased for ${i.name}.`); return i }
    return { ...i, qty: q }
  }).filter(Boolean))
  const typeQty = (key, grams) => setCart((c) => c.map((i) => {
    if (i.key !== key) return i
    const q = r2(Number(grams) / 1000)
    return q > 0 ? { ...i, qty: q } : i
  }))

  const onEnter = (e) => {
    if (e.key !== 'Enter') return
    const code = search.trim()
    const prods = data?.results || []
    const byPack = prods.flatMap((p) => p.packs.filter((k) => k.barcode === code).map((k) => [p, k]))[0]
    if (byPack) { const [p, k] = byPack; addLine(p, optionsOf(p).find((o) => o.pack === k.id), 1); return setSearch('') }
    const hit = prods.find((p) => p.barcode === code) || (prods.length === 1 ? prods[0] : null)
    if (hit) { choose(hit); setSearch('') } else setErr('No product matches that barcode.')
  }

  const checkout = async () => {
    setBusy(true); setErr('')
    try {
      const order = await api('/orders/pos-bill/', { method: 'POST', body: { payment_method: method, customer_phone: phone, customer_name: custName, paid: paidInput === '' ? null : Number(paidInput), discount: discount > 0 ? discount : 0, items: cart.map((i) => ({ product: i.product, pack: i.pack, quantity: i.qty })) } })
      setBill(order); setCart([]); setPhone(''); setCustName(''); setPaidInput(''); setFinalInput(''); reload()
    } catch (x) { setErr(x.message) } finally { setBusy(false) }
  }
  const newBill = () => { setBill(null); searchRef.current?.focus() }
  const qtyLabel = (i) => (i.loose ? fmtQty(i.qty, i.unit) : i.qty)

  return (
    <>
      <PageHead title="POS billing" sub="Scan a barcode or search. Add boxes or loose weight, give a discount if the customer asks, then print the bill." />
      <div className="grid gap-4 lg:grid-cols-[1fr_400px]">
        <div>
          <div className="relative mb-4">
            <ScanLine size={18} className="absolute left-3 top-2.5 text-accent" />
            <input ref={searchRef} autoFocus className="input pl-10 !py-3" placeholder="Scan barcode or type a product name, then press Enter" value={search} onChange={(e) => setSearch(e.target.value)} onKeyDown={onEnter} />
          </div>
          <ErrorNote msg={!pick ? err : ''} />
          <div className="grid gap-3 grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
            {data?.results.filter((p) => p.is_listed).map((p) => {
              const out = Number(p.sellable) <= 0
              const opts = optionsOf(p)
              return (
                <button key={p.id} onClick={() => choose(p)} disabled={out}
                  className="glass overflow-hidden text-left transition hover:border-accent/60 hover:shadow-glow active:scale-[0.98] disabled:opacity-40">
                  <ProductImg src={p.image} emoji={p.emoji} name={p.product_name} className="h-24 w-full" textSize="text-5xl" />
                  <div className="p-3">
                    <p className="text-sm font-medium leading-snug">{p.product_name}</p>
                    <p className="text-gold font-semibold mt-1 text-sm">{inrP(opts[0]?.price)}{opts[0]?.loose ? <span className="text-xs font-normal text-slate-500"> / {perUnit(p.unit)}</span> : <span className="text-xs font-normal text-slate-500"> · {opts[0]?.label}</span>}</p>
                    <p className={`text-xs mt-1 ${p.low_stock ? 'text-amber-300' : 'text-slate-500'}`}>{out ? 'Out of stock' : `${p.sellable_text} in stock`}{opts.length > 1 ? ` · ${opts.length} options` : ''}</p>
                  </div>
                </button>
              )
            })}
          </div>
          {data && !data.results.length && <Empty>No product found. Check the spelling or scan again.</Empty>}
        </div>

        <aside id="bill" className="glass p-5 h-fit lg:sticky lg:top-8 scroll-mt-20">
          <h2 className="font-medium mb-3">Current bill</h2>
          <ErrorNote msg={pick ? '' : err} />
          {cart.length ? (
            <div className="divide-y divide-white/5 mb-4">
              {cart.map((i) => (
                <div key={i.key} className="py-2.5 flex items-center gap-2">
                  <div className="flex-1 min-w-0"><p className="text-sm truncate">{i.name}</p>
                    <p className="text-xs text-slate-500">{i.loose ? 'Loose' : i.label} · {inrP(i.price)}{i.loose ? ` / ${perUnit(i.unit)}` : ''}{i.mrp > i.price && <span className="text-neon"> · MRP {inrP(i.mrp)}</span>}</p></div>
                  <button className="btn-ghost !p-1.5" aria-label="Fewer" onClick={() => step(i.key, -1)}><Minus size={14} /></button>
                  {i.loose && i.unit !== 'piece'
                    ? <input aria-label="Amount in grams or ml" className="input !w-[74px] !px-2 !py-1 text-center" type="number" min="1" value={Math.round(i.qty * 1000)} onChange={(e) => typeQty(i.key, e.target.value)} title={i.unit === 'kg' ? 'grams' : 'ml'} />
                    : <span className="w-8 text-center text-sm">{qtyLabel(i)}</span>}
                  <button className="btn-ghost !p-1.5" aria-label="More" onClick={() => step(i.key, 1)}><Plus size={14} /></button>
                  <span className="w-[68px] text-right text-sm">{inrP(r2(i.price * i.qty))}</span>
                  <button className="text-slate-500 hover:text-red-300" aria-label="Remove" onClick={() => setCart(cart.filter((x) => x.key !== i.key))}><Trash2 size={15} /></button>
                </div>
              ))}
            </div>
          ) : <Empty>Scan the first item to start a bill.</Empty>}

          <div className="space-y-2 mb-4">
            <div><label className="label" htmlFor="cphone">Customer mobile number *</label>
              <input id="cphone" className="input" inputMode="numeric" autoComplete="off" maxLength={10} placeholder="10-digit mobile number" value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))} />
              {phone && !phoneOk && <p className="text-xs text-amber-300 mt-1">Enter all 10 digits.</p>}</div>
            <div><label className="label" htmlFor="cname">Customer name (optional)</label>
              <input id="cname" className="input" autoComplete="off" value={custName} onChange={(e) => setCustName(e.target.value)} /></div>
          </div>

          {cart.length > 0 && (
            <div className="rounded-xl border border-white/10 p-3 mb-4 space-y-2 text-sm">
              <div className="flex justify-between text-slate-400"><span>Total MRP</span><span>{inrFull(mrpTotal)}</span></div>
              <div className="flex justify-between"><span>Our price</span><span>{inrFull(subtotal)}</span></div>
              <div>
                <label className="label" htmlFor="final">Customer asks for less? Enter the final amount</label>
                <input id="final" className="input" type="number" min="0" step="0.01" max={subtotal} placeholder={`e.g. ${rounds[0] ?? subtotal}`} value={finalInput} onChange={(e) => setFinalInput(e.target.value)} />
                {!!rounds.length && <div className="flex flex-wrap gap-1.5 mt-2">{rounds.map((v) => <button key={v} type="button" className="btn-ghost !py-1 !px-2.5 text-xs" onClick={() => setFinalInput(String(v))}>Round to ₹{v}</button>)}
                  {finalInput !== '' && <button type="button" className="text-xs text-slate-400 px-2" onClick={() => setFinalInput('')}>clear</button>}</div>}
                {discountBad && <p className="text-xs text-red-300 mt-1">Final amount must be between 0 and {inrFull(subtotal)}.</p>}
              </div>
              {discount > 0 && !discountBad && <div className="flex justify-between text-amber-300"><span>Discount given</span><span>-{inrFull(discount)}</span></div>}
              {saved > 0 && <div className="flex justify-between text-neon font-medium"><span>Customer saves (vs MRP)</span><span>{inrFull(saved)}</span></div>}
            </div>
          )}

          <div className="flex justify-between text-lg font-semibold mb-4"><span>Total</span><span className="text-neon">{inrFull(total)}</span></div>
          <div className="mb-4">
            <label className="label" htmlFor="paidnow">Amount paid now (₹)</label>
            <input id="paidnow" className="input" type="number" min="0" max={total} step="0.01" placeholder={`Full: ${total}`} value={paidInput} onChange={(e) => setPaidInput(e.target.value)} />
            {paidBad && cart.length > 0 && <p className="text-xs text-red-300 mt-1">Amount must be between 0 and {inrFull(total)}.</p>}
            {!paidBad && due > 0 && <p className="text-xs text-amber-300 mt-1">Balance {inrFull(due)} will be pending for this customer.</p>}
          </div>
          <div className="grid grid-cols-3 gap-2 mb-4">
            {['cash', 'upi', 'card'].map((m) => <button key={m} onClick={() => setMethod(m)} className={`btn border ${method === m ? 'border-accent text-accent-soft bg-accent/15' : 'border-white/10 text-slate-400'}`}>{m.toUpperCase()}</button>)}
          </div>
          <button className="btn-primary w-full !py-3" disabled={!cart.length || !phoneOk || paidBad || discountBad || busy} onClick={checkout}>{busy ? 'Billing…' : due > 0 ? `Bill with ${inrFull(due)} pending` : `Take ${method} payment & print`}</button>
        </aside>
      </div>

      {cart.length > 0 && (
        <div className="lg:hidden fixed bottom-0 inset-x-0 z-40 p-3 bg-ink-950/95 border-t border-white/10 backdrop-blur">
          <button className="btn-primary w-full !py-3" onClick={() => document.getElementById('bill')?.scrollIntoView({ behavior: 'smooth' })}>View bill · {cart.length} items · {inrFull(total)}</button>
        </div>
      )}
      <div className="h-16 lg:hidden" aria-hidden />

      {/* choose pack / loose */}
      <Modal open={!!pick} onClose={() => setPick(null)} title={pick?.product_name || ''}>
        {pick && (
          <div className="space-y-3">
            <ErrorNote msg={err} />
            <p className="text-xs text-slate-400">Loose stock: <b className="text-white">{pick.loose_text}</b></p>
            {optionsOf(pick).map((o) => (
              <div key={o.key} className="rounded-xl border border-white/10 p-3">
                {!o.loose ? (
                  <div className="flex items-center justify-between gap-3">
                    <div><p className="font-medium">{o.label}</p><p className="text-sm"><b className="text-gold">{inrP(o.price)}</b>{o.mrp > o.price && <span className="text-slate-500 line-through ml-2">{inrP(o.mrp)}</span>}
                      <span className="text-xs text-slate-500 ml-2">{Math.floor(o.avail / o.size)} box available</span></p></div>
                    <button className="btn-primary" onClick={() => addLine(pick, o, 1)}><Plus size={15} /> Add</button>
                  </div>
                ) : (
                  <div>
                    <p className="font-medium">Loose <span className="text-sm text-gold font-semibold ml-1">{inrP(o.price)} / {perUnit(pick.unit)}</span>{o.mrp > o.price && <span className="text-slate-500 line-through ml-2 text-sm">{inrP(o.mrp)}</span>}</p>
                    {pick.unit === 'piece'
                      ? <button className="btn-primary mt-2" onClick={() => addLine(pick, o, 1)}><Plus size={15} /> Add 1 piece</button>
                      : <>
                        <div className="flex flex-wrap gap-2 mt-2">{CHIPS[pick.unit].filter(([q]) => q >= o.step).map(([q, t]) => <button key={t} className="btn-ghost !py-1.5 text-xs" onClick={() => addLine(pick, o, q)}>+ {t}</button>)}</div>
                        <div className="flex gap-2 mt-2">
                          <input className="input" type="number" min="1" placeholder={`Type ${pick.unit === 'kg' ? 'grams' : 'ml'}, e.g. 350`} value={looseAmt} onChange={(e) => setLooseAmt(e.target.value)} />
                          <button className="btn-primary" disabled={!(Number(looseAmt) > 0)} onClick={() => { addLine(pick, o, r2(Number(looseAmt) / 1000)); setLooseAmt('') }}>Add</button>
                        </div>
                        {Number(looseAmt) > 0 && <p className="text-xs text-slate-400 mt-1">= {inrFull(o.price * Number(looseAmt) / 1000)}</p>}
                      </>}
                  </div>
                )}
              </div>
            ))}
            <button className="btn-ghost w-full" onClick={() => { setPick(null); setErr(''); searchRef.current?.focus() }}>Done</button>
          </div>
        )}
      </Modal>

      <ReceiptModal order={bill} shop={shop.data} onClose={newBill}><button className="btn-ghost flex-1" onClick={newBill}>New bill</button></ReceiptModal>
    </>
  )
}
