import { useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, Truck } from 'lucide-react'
import { api } from '../api'
import { useAuth } from '../auth.jsx'
import { Badge, Empty, ErrorNote, PageHead, ProductImg, useFetch } from '../components/ui.jsx'
import SearchBox, { matches } from '../components/SearchBox.jsx'

// opened from the dashboard "Low-stock items" card
export default function LowStock() {
  const { isAdmin } = useAuth()
  const [q, setQ] = useState('')
  const { data, loading, error } = useFetch(() => api('/products/', { params: { low_stock: 1, all: 1 } }))
  const list = (data?.results || []).filter((p) => matches(q, p.product_name, p.category_name))
  const out = list.filter((p) => Number(p.sellable) <= 0)
  const low = list.filter((p) => Number(p.sellable) > 0)
  const unit = (u) => (u === 'piece' ? 'pcs' : u === 'kg' ? 'kg' : 'L')

  const Row = ({ p, i }) => (
    <div className="glass lift p-4 flex flex-wrap items-center gap-x-4 gap-y-3 fade-up" style={{ animationDelay: `${Math.min(i, 10) * 40}ms` }}>
      <ProductImg src={p.image} emoji={p.emoji} name={p.product_name} className="h-14 w-14 rounded-xl shrink-0" textSize="text-2xl" />
      <div className="flex-1 min-w-[160px]">
        <p className="font-medium">{p.product_name}</p>
        <p className="text-xs text-slate-400">{p.emoji} {p.category_name}</p>
      </div>
      <div className="text-sm text-right">
        <p className={Number(p.sellable) <= 0 ? 'text-red-300 font-medium' : 'text-amber-300 font-medium'}>{Number(p.sellable) <= 0 ? 'Out of stock' : `${p.sellable_text} left`}</p>
        <p className="text-xs text-slate-500">Alert level {Number(p.reorder_level)} {unit(p.unit)}</p>
      </div>
      {isAdmin && <Link to="/admin/purchases" className="btn-ghost !py-1.5 text-xs"><Truck size={14} /> Purchase more</Link>}
    </div>
  )

  return (
    <>
      <PageHead title="Low stock" sub="Products on sale that are at or below their low stock alert level." />
      <ErrorNote msg={error} />
      <SearchBox className="mb-4 max-w-md" value={q} onChange={setQ} placeholder="Search product or category…" />
      {!loading && !list.length && <div className="glass"><Empty>{q ? 'No match for your search.' : 'Everything is well stocked. 🎉'}</Empty></div>}
      {!!out.length && <><h2 className="text-sm font-medium text-red-300 flex items-center gap-2 mb-2"><AlertTriangle size={15} /> Out of stock <Badge kind="cancelled">{out.length}</Badge></h2><div className="space-y-3 mb-6">{out.map((p, i) => <Row key={p.id} p={p} i={i} />)}</div></>}
      {!!low.length && <><h2 className="text-sm font-medium text-amber-300 flex items-center gap-2 mb-2"><AlertTriangle size={15} /> Running low <Badge kind="pending">{low.length}</Badge></h2><div className="space-y-3">{low.map((p, i) => <Row key={p.id} p={p} i={i} />)}</div></>}
    </>
  )
}
