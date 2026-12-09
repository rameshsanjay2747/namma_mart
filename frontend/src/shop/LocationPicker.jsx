import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowLeft, Crosshair, Loader2, MapPin, Search } from 'lucide-react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { api } from '../api'
import { ErrorNote } from '../components/ui.jsx'

const DEFAULT = [13.0827, 80.2707]   // Chennai; replaced by the customer's real location
const NOMI = 'https://nominatim.openstreetmap.org'
const LABELS = ['Home', 'Work', 'Other']

// Swiggy / Zomato style: the pin stays in the middle, the customer drags the map under it
// (or taps "Use current location"). Address text is filled from the pin using OpenStreetMap.
export default function LocationPicker({ onClose, onSaved, autoLocate = true }) {
  const box = useRef(); const map = useRef()
  const [pos, setPos] = useState({ lat: DEFAULT[0], lng: DEFAULT[1] })
  const [moving, setMoving] = useState(false)
  const [locating, setLocating] = useState(false)
  const [geoBusy, setGeoBusy] = useState(false)
  const [note, setNote] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [q, setQ] = useState(''); const [hits, setHits] = useState([])
  const [f, setF] = useState({ label: 'Home', house: '', area: '', city: '', pincode: '' })

  const locate = useCallback(() => {
    if (!navigator.geolocation) return setNote('This browser cannot find your location. Drag the map or search instead.')
    setLocating(true); setNote('')
    navigator.geolocation.getCurrentPosition(
      (p) => { setLocating(false); map.current?.setView([p.coords.latitude, p.coords.longitude], 17) },
      (e) => { setLocating(false); setNote(e.code === 1 ? 'Location permission is off. Allow it in your browser, or drag the map to your door.' : 'Could not get your location. Drag the map to your door.') },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 })
  }, [])

  useEffect(() => {
    const m = L.map(box.current, { zoomControl: false, attributionControl: true }).setView(DEFAULT, 16)
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(m)
    m.on('movestart', () => setMoving(true))
    m.on('moveend', () => { setMoving(false); const c = m.getCenter(); setPos({ lat: c.lat, lng: c.lng }) })
    map.current = m
    if (autoLocate) locate()
    return () => m.remove()
    // eslint-disable-next-line
  }, [])

  // pin moved -> look up the street / area / pincode
  useEffect(() => {
    const t = setTimeout(async () => {
      setGeoBusy(true)
      try {
        const r = await fetch(`${NOMI}/reverse?format=jsonv2&addressdetails=1&zoom=18&lat=${pos.lat}&lon=${pos.lng}`, { headers: { 'Accept-Language': 'en' } })
        const a = (await r.json()).address || {}
        const area = [a.road, a.neighbourhood || a.suburb || a.residential, a.city_district].filter(Boolean).join(', ')
        setF((x) => ({ ...x, area: area || a.suburb || a.village || x.area, city: a.city || a.town || a.village || a.state_district || x.city, pincode: (a.postcode || '').replace(/\D/g, '').slice(0, 6) || x.pincode }))
      } catch { /* offline: the customer can type the address */ } finally { setGeoBusy(false) }
    }, 600)
    return () => clearTimeout(t)
  }, [pos])

  useEffect(() => {
    if (q.trim().length < 3) return setHits([])
    const t = setTimeout(async () => {
      try { setHits(await (await fetch(`${NOMI}/search?format=jsonv2&limit=5&countrycodes=in&q=${encodeURIComponent(q)}`)).json()) } catch { setHits([]) }
    }, 500)
    return () => clearTimeout(t)
  }, [q])

  const ok = f.house.trim() && f.area.trim() && f.city.trim() && /^\d{6}$/.test(f.pincode)
  const save = async (e) => {
    e.preventDefault(); setBusy(true); setErr('')
    try {
      const a = await api('/shop/addresses/', { method: 'POST', body: { label: f.label, address: [f.house.trim(), f.area.trim()].filter(Boolean).join(', ').slice(0, 255), city: f.city.trim(), pincode: f.pincode.trim(), latitude: pos.lat.toFixed(6), longitude: pos.lng.toFixed(6) } })
      onSaved(a)
    } catch (x) { setErr(x.message) } finally { setBusy(false) }
  }
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })

  return (
    <div className="fixed inset-0 z-[70] overflow-hidden bg-white flex flex-col md:items-center md:justify-center md:bg-black/50">
      <div className="flex flex-col flex-1 md:flex-none w-full md:max-w-xl md:h-[92vh] bg-white md:rounded-3xl overflow-hidden">
        <div className="flex items-center gap-3 px-4 py-3 border-b border-slate-100">
          <button onClick={onClose} aria-label="Back" className="h-9 w-9 grid place-items-center rounded-full bg-slate-100"><ArrowLeft size={18} /></button>
          <h2 className="font-extrabold text-lg">Set delivery location</h2>
        </div>

        <div className="relative h-[42%] min-h-[230px] md:h-72 shrink-0 overflow-hidden">
          <div ref={box} className="absolute inset-0 bg-slate-100" aria-label="Map" />
          {/* search */}
          <div className="absolute z-[500] top-3 inset-x-3">
            <div className="relative"><Search size={16} className="absolute left-3.5 top-3.5 text-slate-400" />
              <input className="sinput !pl-10 shadow-lg" placeholder="Search your area, street or landmark" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search place" /></div>
            {!!hits.length && (
              <div className="mt-1 bg-white rounded-xl shadow-xl border border-slate-100 overflow-hidden">
                {hits.map((h) => <button key={h.place_id} className="w-full text-left px-3.5 py-2.5 text-sm border-b border-slate-50 last:border-0 hover:bg-brand-50 flex gap-2" onClick={() => { map.current.setView([+h.lat, +h.lon], 17); setQ(''); setHits([]) }}>
                  <MapPin size={15} className="mt-0.5 shrink-0 text-brand-600" /><span className="line-clamp-2">{h.display_name}</span></button>)}
              </div>
            )}
          </div>
          {/* centre pin */}
          <div className="pointer-events-none absolute z-[400] left-1/2 top-1/2 -translate-x-1/2 -translate-y-full transition-transform duration-150" style={{ transform: `translate(-50%, ${moving ? '-120%' : '-100%'})` }}>
            <svg width="40" height="52" viewBox="0 0 40 52" aria-hidden><path d="M20 1C10 1 2 9 2 19c0 13 18 31 18 31s18-18 18-31C38 9 30 1 20 1z" fill="#6d28d9" stroke="#fff" strokeWidth="2.5" /><circle cx="20" cy="19" r="7" fill="#fff" /></svg>
          </div>
          <div className="pointer-events-none absolute z-[390] left-1/2 top-1/2 h-2 w-4 -translate-x-1/2 rounded-full bg-black/25 blur-[2px]" />
          <button onClick={locate} className="absolute z-[500] bottom-3 right-3 sbtn bg-white text-brand-700 shadow-lg border border-brand-200 !py-2" disabled={locating}>
            {locating ? <Loader2 size={16} className="animate-spin" /> : <Crosshair size={16} />} Use current location</button>
        </div>

        <form onSubmit={save} className="flex-1 overflow-y-auto p-4 space-y-3">
          {note && <p className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">{note}</p>}
          <ErrorNote msg={err} />
          <div className="flex gap-2.5 items-start rounded-2xl bg-brand-50 border border-brand-100 p-3">
            <MapPin className="text-brand-600 shrink-0 mt-0.5" size={20} />
            <div className="text-sm min-w-0"><p className="font-bold text-slate-800">{geoBusy ? 'Finding address…' : f.area || 'Move the map to your door'}</p>
              <p className="text-slate-500 text-xs">{[f.city, f.pincode].filter(Boolean).join(' - ') || 'Pin shows exactly where we deliver'}</p></div>
          </div>
          <div><label className="slabel" htmlFor="house">House / flat / floor (optional)</label><input id="house" className="sinput" placeholder="e.g. Flat 4B, Sri Nilayam" value={f.house} onChange={set('house')} /></div>
          <div><label className="slabel" htmlFor="area">Street / area (optional)</label><input id="area" className="sinput" value={f.area} onChange={set('area')} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="slabel" htmlFor="city">City (optional)</label><input id="city" className="sinput" value={f.city} onChange={set('city')} /></div>
            <div><label className="slabel" htmlFor="pin">Pincode (optional)</label><input id="pin" className="sinput" inputMode="numeric" maxLength={6} value={f.pincode} onChange={(e) => setF({ ...f, pincode: e.target.value.replace(/\D/g, '') })} /></div>
          </div>
          <div><p className="slabel">Save as</p>
            <div className="flex gap-2">{LABELS.map((l) => <button type="button" key={l} onClick={() => setF({ ...f, label: l })} className={`sbtn !py-2 border ${f.label === l ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-slate-600 border-slate-200'}`}>{l}</button>)}</div></div>
          <button className="sbtn-primary w-full !py-3.5 text-base" disabled={!ok || busy}>{busy ? 'Saving…' : 'Save & deliver here'}</button>
        </form>
      </div>
    </div>
  )
}
