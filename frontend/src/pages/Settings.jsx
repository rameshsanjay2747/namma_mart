import { useEffect, useRef, useState } from 'react'
import { ImagePlus } from 'lucide-react'
import { api } from '../api'
import { ErrorNote, PageHead, useFetch } from '../components/ui.jsx'
import { ReceiptBody } from '../components/Receipt.jsx'

const sample = {
  id: 1042, created_at: new Date().toISOString(), customer_name: 'Regular customer', customer_phone: '9840011111', cashier: 'Karthik', order_type: 'pos',
  mrp_total: 667, subtotal: 639, discount_amount: 39, total_amount: 600, you_saved: 67, payment_method: 'cash', paid_amount: 600, balance_due: 0,
  items: [
    { id: 1, product_name: 'Coconut Oil', pack_label: '1 L bottle', unit_price: 100, mrp: 105, saved: 10, quantity: 2, qty_text: '2', amount: 200 },
    { id: 2, product_name: 'Lux Soap', pack_label: 'Combo of 4', unit_price: 120, mrp: 124, saved: 4, quantity: 1, qty_text: '1', amount: 120 },
    { id: 3, product_name: 'Sugar', pack_label: '', unit: 'kg', unit_price: 46, mrp: 50, saved: 2, quantity: 0.5, qty_text: '500 g', amount: 23 },
    { id: 4, product_name: 'Biscuit', pack_label: '', unit: 'piece', unit_price: 30, mrp: 32, saved: 6, quantity: 3, qty_text: '3 pcs', amount: 90 },
  ],
}

export default function Settings() {
  const { data, reload } = useFetch(() => api('/settings/shop/'))
  const [f, setF] = useState(null)
  const [logo, setLogo] = useState(null)
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const file = useRef()
  useEffect(() => { if (data) setF(data) }, [data])
  if (!f) return <p className="text-slate-400">Loading…</p>
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })

  const save = async (e) => {
    e.preventDefault(); setErr(''); setMsg('')
    try {
      const fd = new FormData()
      ;['name', 'tagline', 'phone', 'email', 'address', 'gstin', 'footer_note', 'paper_width'].forEach((k) => fd.append(k, f[k] ?? ''))
      if (logo) fd.append('logo', logo)
      if (f.remove_logo) fd.append('remove_logo', 'true')
      await api('/settings/shop/', { method: 'PATCH', body: fd })
      setLogo(null); setMsg('Saved. New bills use these details.'); reload()
    } catch (x) { setErr(x.message) }
  }
  const preview = logo ? URL.createObjectURL(logo) : f.remove_logo ? null : f.logo
  return (
    <>
      <PageHead title="Shop & bill settings" sub="Your shop name, logo and contact details are printed on every thermal bill and shown on the website." />
      <div className="grid gap-6 lg:grid-cols-[1fr_auto]">
        <form onSubmit={save} className="glass p-5 space-y-4 max-w-xl">
          <ErrorNote msg={err} />
          {msg && <p className="text-sm text-neon bg-neon/10 border border-neon/20 rounded-xl px-3 py-2">{msg}</p>}
          <div className="flex gap-3 items-center">
            <button type="button" onClick={() => file.current.click()} className="h-20 w-20 rounded-2xl border border-dashed border-white/20 grid place-items-center overflow-hidden text-slate-400 hover:border-neon/60">
              {preview ? <img src={preview} alt="Logo" className="h-full w-full object-contain bg-white" /> : <ImagePlus size={22} />}
            </button>
            <input ref={file} type="file" accept="image/*" hidden onChange={(e) => { setLogo(e.target.files?.[0] || null); setF({ ...f, remove_logo: false }) }} />
            <div className="text-sm text-slate-400">Shop logo<br /><span className="text-xs">Square or wide PNG. Printed in black &amp; white on the bill.</span>
              {preview && <button type="button" className="block text-xs text-red-300 mt-1" onClick={() => { setLogo(null); setF({ ...f, remove_logo: true }) }}>Remove logo</button>}</div>
          </div>
          <div><label className="label">Shop name</label><input className="input" required value={f.name} onChange={set('name')} /></div>
          <div><label className="label">Tagline (website)</label><input className="input" value={f.tagline} onChange={set('tagline')} /></div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div><label className="label">Contact number</label><input className="input" value={f.phone} onChange={set('phone')} /></div>
            <div><label className="label">Email</label><input className="input" value={f.email} onChange={set('email')} /></div>
          </div>
          <div><label className="label">Address</label><input className="input" value={f.address} onChange={set('address')} /></div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div><label className="label">GSTIN (optional)</label><input className="input" value={f.gstin} onChange={set('gstin')} /></div>
            <div><label className="label">Thermal paper width</label>
              <select className="input" value={f.paper_width} onChange={(e) => setF({ ...f, paper_width: Number(e.target.value) })}><option value={80}>80 mm (standard)</option><option value={58}>58 mm (small)</option></select></div>
          </div>
          <div><label className="label">Message at the bottom of the bill</label><input className="input" value={f.footer_note} onChange={set('footer_note')} /></div>
          <button className="btn-primary w-full">Save settings</button>
        </form>
        <div>
          <p className="label">Bill preview</p>
          <div className="rounded-xl bg-slate-200 p-3 overflow-x-auto"><div className="shadow-lg w-fit mx-auto"><ReceiptBody order={sample} shop={{ ...f, logo: preview }} width={f.paper_width} /></div></div>
        </div>
      </div>
    </>
  )
}
