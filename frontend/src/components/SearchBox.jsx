import { Search, X } from 'lucide-react'

export default function SearchBox({ value, onChange, placeholder = 'Search…', className = '' }) {
  return (
    <div className={`relative ${className}`}>
      <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" aria-hidden="true" />
      <input className="input !pl-9 !pr-9" type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} />
      {value && <button type="button" className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-white" aria-label="Clear search" onClick={() => onChange('')}><X size={14} /></button>}
    </div>
  )
}

// case-insensitive "does any field contain the search text"
export const matches = (q, ...fields) => {
  const t = (q || '').trim().toLowerCase()
  return !t || fields.some((f) => String(f ?? '').toLowerCase().includes(t))
}
