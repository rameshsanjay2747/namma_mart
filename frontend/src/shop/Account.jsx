import { LogOut, MapPin, Plus, Trash2 } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { api } from '../api'
import { useAuth } from '../auth.jsx'
import { useShop } from './ShopLayout.jsx'

export default function Account() {
  const { user, logout } = useAuth()
  const { addresses, reloadAddresses, openMap, say } = useShop()
  const nav = useNavigate()
  const remove = async (a) => {
    try { await api(`/shop/addresses/${a.id}/`, { method: 'DELETE' }); reloadAddresses() } catch (x) { say(x.message) }
  }
  return (
    <div className="max-w-xl">
      <div className="scard p-5 flex items-center gap-4 mb-4">
        <span className="h-14 w-14 rounded-full bg-gradient-to-br from-brand-500 to-brand-700 text-white grid place-items-center text-xl font-extrabold">{(user.name || '?')[0].toUpperCase()}</span>
        <div className="min-w-0"><p className="font-extrabold text-lg truncate">{user.name}</p><p className="text-sm text-slate-500 truncate">{user.email}{user.phone ? ` · ${user.phone}` : ''}</p></div>
      </div>
      <h2 className="font-extrabold mb-2">Saved addresses</h2>
      <div className="space-y-2 mb-3">
        {addresses.map((a) => (
          <div key={a.id} className="scard p-3.5 flex items-start gap-3"><MapPin size={18} className="text-brand-600 mt-0.5 shrink-0" />
            <div className="flex-1 text-sm"><b>{a.label || 'Home'}</b><p className="text-slate-500">{a.address}, {a.city} - {a.pincode}</p></div>
            <button aria-label="Delete address" className="text-slate-300 hover:text-red-500" onClick={() => remove(a)}><Trash2 size={16} /></button></div>
        ))}
        {!addresses.length && <p className="text-sm text-slate-500">No address saved yet.</p>}
      </div>
      <button className="sbtn-soft w-full mb-6" onClick={openMap}><Plus size={16} /> Add address using map</button>
      <button className="sbtn-ghost w-full !text-red-600" onClick={() => { logout(); nav('/shop') }}><LogOut size={16} /> Sign out</button>
    </div>
  )
}
