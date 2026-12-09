import { useState } from 'react'
<<<<<<< HEAD
import { ImagePlus, Pencil, Plus, Tags, Trash2, X } from 'lucide-react'
import { api } from '../api'
import { useAuth } from '../auth.jsx'
import SearchBox, { matches } from '../components/SearchBox.jsx'
import { Badge, Empty, ErrorNote, Modal, PageHead, ProductImg, useFetch } from '../components/ui.jsx'

// Step 1 of the flow: only the catalogue. Category + product NAME. No price, no stock, no unit here.
// Price, stock and expiry come later: Purchases -> Selling products.
// photo picker with a live preview: choose a file, see it before saving
function ImagePick({ file, current, onFile, onRemove, label = 'Product photo' }) {
  const preview = file ? URL.createObjectURL(file) : current
  return (
    <div>
      <label className="label">{label} <span className="text-slate-500">(e.g. the coconut oil bottle)</span></label>
      <div className="flex items-center gap-3">
        <div className="h-20 w-20 rounded-2xl overflow-hidden border border-white/10 bg-black/20 grid place-items-center shrink-0">
          {preview ? <img src={preview} alt="Preview" className="h-full w-full object-cover" /> : <ImagePlus className="text-slate-500" />}
        </div>
        <div className="flex flex-col gap-2">
          <label className="btn-ghost cursor-pointer !py-1.5 text-xs">{preview ? 'Change photo' : 'Choose photo'}
            <input type="file" accept="image/*" className="sr-only" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} /></label>
          {preview && <button type="button" className="btn-danger !py-1.5 text-xs" onClick={onRemove}><X size={13} /> Remove</button>}
        </div>
      </div>
    </div>
  )
}

=======
import { Pencil, Plus, Tags, Trash2 } from 'lucide-react'
import { api } from '../api'
import { useAuth } from '../auth.jsx'
import SearchBox, { matches } from '../components/SearchBox.jsx'
import { Badge, Empty, ErrorNote, Modal, PageHead, useFetch } from '../components/ui.jsx'

// Step 1 of the flow: only the catalogue. Category + product NAME. No price, no stock, no unit here.
// Price, stock and expiry come later: Purchases -> Selling products.
>>>>>>> f241df9a5e14a9258f90a9dc5095e9bb1760d9d7
export default function Products() {
  const { isAdmin } = useAuth()
  const cats = useFetch(() => api('/categories/'))
  const prods = useFetch(() => api('/products/', { params: { all: 1 } }))
  const [cat, setCat] = useState('')
  const [err, setErr] = useState('')
  const [catForm, setCatForm] = useState(null)
  const [name, setName] = useState('')
<<<<<<< HEAD
  const [img, setImg] = useState(null)
=======
>>>>>>> f241df9a5e14a9258f90a9dc5095e9bb1760d9d7
  const [q, setQ] = useState('')
  const [edit, setEdit] = useState(null) // { id, name, category }

  const list = (prods.data?.results || []).filter((p) => (!cat || String(p.category) === String(cat)) && matches(q, p.product_name, p.category_name))
  const current = cats.data?.find((c) => String(c.id) === String(cat))

  const saveCat = async (e) => {
    e.preventDefault(); setErr('')
    try { await api('/categories/', { method: 'POST', body: { category_name: catForm.name, emoji: catForm.emoji } }); setCatForm(null); cats.reload() } catch (x) { setErr(x.message) }
  }
  const delCat = async (c) => {
    if (!confirm(`Delete category ${c.category_name}?`)) return
    setErr('')
    try { await api(`/categories/${c.id}/`, { method: 'DELETE' }); if (String(cat) === String(c.id)) setCat(''); cats.reload() } catch (x) { setErr(x.message) }
  }
  const addProduct = async (e) => {
    e.preventDefault(); setErr('')
    if (!cat) return setErr('Select a category first.')
<<<<<<< HEAD
    const fd = new FormData()
    fd.append('product_name', name.trim()); fd.append('category', cat); fd.append('loose_enabled', 'true')  // form posts treat a missing checkbox as false
    if (img) fd.append('image', img)
    try { await api('/products/', { method: 'POST', body: fd }); setName(''); setImg(null); prods.reload(); cats.reload() } catch (x) { setErr(x.message) }
  }
  const saveEdit = async (e) => {
    e.preventDefault(); setErr('')
    const fd = new FormData()
    fd.append('product_name', edit.name.trim()); fd.append('category', edit.category)
    if (edit.file) fd.append('image', edit.file)
    else if (edit.remove) fd.append('remove_image', 'true')
    try { await api(`/products/${edit.id}/`, { method: 'PATCH', body: fd }); setEdit(null); prods.reload(); cats.reload() } catch (x) { setErr(x.message) }
=======
    try { await api('/products/', { method: 'POST', body: { product_name: name.trim(), category: cat } }); setName(''); prods.reload(); cats.reload() } catch (x) { setErr(x.message) }
  }
  const saveEdit = async (e) => {
    e.preventDefault(); setErr('')
    try { await api(`/products/${edit.id}/`, { method: 'PATCH', body: { product_name: edit.name.trim(), category: edit.category } }); setEdit(null); prods.reload(); cats.reload() } catch (x) { setErr(x.message) }
>>>>>>> f241df9a5e14a9258f90a9dc5095e9bb1760d9d7
  }
  const delProduct = async (p) => {
    if (!confirm(`Remove ${p.product_name}?`)) return
    setErr('')
    try { await api(`/products/${p.id}/`, { method: 'DELETE' }); prods.reload(); cats.reload() } catch (x) { setErr(x.message) }
  }

  return (
    <>
      <PageHead title="Our products" sub="Step 1: add categories and product names. Prices, stock and expiry come later from Purchases and Selling products.">
        {isAdmin && <button className="btn-ghost" onClick={() => { setErr(''); setCatForm({ name: '', emoji: '' }) }}><Tags size={16} /> Add category</button>}
      </PageHead>
      <ErrorNote msg={!catForm ? err : ''} />

      <div className="grid gap-4 lg:grid-cols-[260px_1fr]">
        <div className="glass p-3 space-y-1 h-fit">
          <button onClick={() => setCat('')} className={`w-full text-left rounded-xl px-3 py-2 text-sm ${!cat ? 'bg-accent/15 text-accent-soft border border-accent/40' : 'text-slate-300 hover:bg-white/5'}`}>All products</button>
          {cats.data?.map((c) => (
            <div key={c.id} className={`flex items-center rounded-xl pr-1 ${String(cat) === String(c.id) ? 'bg-accent/15 border border-accent/40' : 'hover:bg-white/5'}`}>
              <button onClick={() => setCat(c.id)} className="flex-1 text-left px-3 py-2 text-sm truncate">{c.emoji} {c.category_name} <span className="text-slate-500">({c.product_count})</span></button>
              {isAdmin && <button className="p-2 text-slate-500 hover:text-red-300" aria-label={`Delete ${c.category_name}`} onClick={() => delCat(c)}><Trash2 size={14} /></button>}
            </div>
          ))}
          {!cats.loading && !cats.data?.length && <Empty>No categories yet.</Empty>}
        </div>

        <div className="space-y-4">
          {isAdmin && (
<<<<<<< HEAD
            <form onSubmit={addProduct} className="glass p-4 grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
              <div className="space-y-3">
                <div><label className="label" htmlFor="pname">New product in {current ? `“${current.category_name}”` : 'selected category'}</label>
                  <input id="pname" className="input" required placeholder="e.g. Good Day, Milky Bikis, Coconut Oil" value={name} onChange={(e) => setName(e.target.value)} /></div>
                <ImagePick file={img} onFile={setImg} onRemove={() => setImg(null)} />
              </div>
=======
            <form onSubmit={addProduct} className="glass p-4 flex flex-col sm:flex-row gap-3 sm:items-end">
              <div className="flex-1"><label className="label" htmlFor="pname">New product in {current ? `“${current.category_name}”` : 'selected category'}</label>
                <input id="pname" className="input" required placeholder="e.g. Good Day, Milky Bikis, Coconut Oil" value={name} onChange={(e) => setName(e.target.value)} /></div>
>>>>>>> f241df9a5e14a9258f90a9dc5095e9bb1760d9d7
              <button className="btn-primary" disabled={!cat}><Plus size={16} /> Add product</button>
            </form>
          )}
          {isAdmin && !cat && <p className="text-xs text-amber-300">Select a category on the left to add products into it.</p>}

          <SearchBox className="max-w-md" value={q} onChange={setQ} placeholder="Search product or category…" />
          <div className="glass overflow-x-auto">
            <table className="w-full min-w-[520px]">
              <thead><tr className="border-b border-white/10"><th className="th">Product</th><th className="th">Category</th><th className="th">Status</th>{isAdmin && <th className="th" />}</tr></thead>
              <tbody>
                {list.map((p) => (
<<<<<<< HEAD
                  <tr key={p.id} className="border-b border-white/5 hover:bg-white/[0.03] transition">
                    <td className="td"><div className="flex items-center gap-3"><ProductImg src={p.image} emoji={p.emoji} name={p.product_name} className="h-11 w-11 rounded-xl shrink-0" textSize="text-xl" /><span className="font-medium">{p.product_name}</span></div></td>
                    <td className="td text-slate-400">{p.emoji} {p.category_name}</td>
                    <td className="td">{p.is_listed ? <Badge kind="delivered">On sale · {p.sellable_text}</Badge> : Number(p.stock) > 0 ? <Badge kind="pending">Purchased, not on sale yet</Badge> : <span className="text-xs text-slate-500">Not purchased yet</span>}</td>
                    {isAdmin && <td className="td text-right whitespace-nowrap"><button className="btn-ghost !p-2 mr-1" aria-label={`Edit ${p.product_name}`} onClick={() => { setErr(''); setEdit({ id: p.id, name: p.product_name, category: p.category, image: p.image, file: null, remove: false }) }}><Pencil size={14} /></button><button className="btn-danger !p-2" aria-label={`Remove ${p.product_name}`} onClick={() => delProduct(p)}><Trash2 size={14} /></button></td>}
=======
                  <tr key={p.id} className="border-b border-white/5">
                    <td className="td font-medium">{p.product_name}</td>
                    <td className="td text-slate-400">{p.emoji} {p.category_name}</td>
                    <td className="td">{p.is_listed ? <Badge kind="delivered">On sale · {p.sellable_text}</Badge> : Number(p.stock) > 0 ? <Badge kind="pending">Purchased, not on sale yet</Badge> : <span className="text-xs text-slate-500">Not purchased yet</span>}</td>
                    {isAdmin && <td className="td text-right whitespace-nowrap"><button className="btn-ghost !p-2 mr-1" aria-label={`Edit ${p.product_name}`} onClick={() => { setErr(''); setEdit({ id: p.id, name: p.product_name, category: p.category }) }}><Pencil size={14} /></button><button className="btn-danger !p-2" aria-label={`Remove ${p.product_name}`} onClick={() => delProduct(p)}><Trash2 size={14} /></button></td>}
>>>>>>> f241df9a5e14a9258f90a9dc5095e9bb1760d9d7
                  </tr>
                ))}
              </tbody>
            </table>
            {!prods.loading && !list.length && <Empty>{q ? 'No match for your search.' : 'No products here yet.'}</Empty>}
          </div>
        </div>
      </div>

      <Modal open={!!edit} onClose={() => setEdit(null)} title="Edit product">
        {edit && (
          <form onSubmit={saveEdit} className="space-y-3">
            <ErrorNote msg={err} />
            <div><label className="label" htmlFor="en">Product name</label><input id="en" className="input" required value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></div>
            <div><label className="label" htmlFor="ec">Category</label>
              <select id="ec" className="input" value={edit.category} onChange={(e) => setEdit({ ...edit, category: e.target.value })}>{cats.data?.map((c) => <option key={c.id} value={c.id}>{c.emoji} {c.category_name}</option>)}</select></div>
<<<<<<< HEAD
            <ImagePick file={edit.file} current={edit.remove ? null : edit.image} onFile={(f) => setEdit({ ...edit, file: f, remove: false })} onRemove={() => setEdit({ ...edit, file: null, remove: true })} />
=======
>>>>>>> f241df9a5e14a9258f90a9dc5095e9bb1760d9d7
            <button className="btn-primary w-full">Save changes</button>
          </form>
        )}
      </Modal>

      <Modal open={!!catForm} onClose={() => setCatForm(null)} title="Add category">
        {catForm && (
          <form onSubmit={saveCat} className="space-y-3">
            <ErrorNote msg={err} />
            <div><label className="label" htmlFor="cn">Category name</label><input id="cn" className="input" required placeholder="e.g. Biscuits, Oil, Rice" value={catForm.name} onChange={(e) => setCatForm({ ...catForm, name: e.target.value })} /></div>
            <div><label className="label" htmlFor="ce">Emoji (optional)</label><input id="ce" className="input" maxLength={4} placeholder="🍪" value={catForm.emoji} onChange={(e) => setCatForm({ ...catForm, emoji: e.target.value })} /></div>
            <button className="btn-primary w-full">Save category</button>
          </form>
        )}
      </Modal>
    </>
  )
}
