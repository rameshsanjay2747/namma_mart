import { useState } from 'react'
import { Plus } from 'lucide-react'
import { api, ROLE_LABEL } from '../api'
import { Badge, Empty, ErrorNote, Modal, PageHead, useFetch } from '../components/ui.jsx'

export default function Staff() {
  const { data, error, reload } = useFetch(() => api('/staff/'))
  const [form, setForm] = useState(null)
  const [err, setErr] = useState('')

  const save = async (e) => {
    e.preventDefault(); setErr('')
    try { await api('/staff/', { method: 'POST', body: form }); setForm(null); reload() } catch (x) { setErr(x.message) }
  }
  const toggle = async (s) => { await api(`/staff/${s.id}/`, { method: 'PATCH', body: { is_active: !s.is_active } }); reload() }
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })

  return (
    <>
      <PageHead title="Staff" sub="Cashiers bill at the counter and manage stock. Online delivery staff handle online orders. Only admins manage products, prices, purchases and staff.">
        <button className="btn-primary" onClick={() => { setErr(''); setForm({ username: '', first_name: '', last_name: '', email: '', phone: '', password: '', staff_role: 'cashier' }) }}><Plus size={16} /> Add staff</button>
      </PageHead>
      <ErrorNote msg={error} />
      <div className="md:hidden space-y-3">
        {data?.results.map((s) => (
          <div key={s.id} className="glass p-4">
            <div className="flex justify-between gap-2"><div className="min-w-0"><p className="font-medium truncate">{s.name}</p><p className="text-xs text-slate-500">{s.username}</p></div>
              <Badge kind={s.role === 'admin' ? 'delivered' : 'confirmed'}>{s.role}</Badge></div>
            <div className="flex items-center gap-2 mt-3">
              {s.role === 'staff' ? (
                <select className="input" aria-label="Job" value={s.staff_role} onChange={async (e) => { await api(`/staff/${s.id}/`, { method: 'PATCH', body: { staff_role: e.target.value } }); reload() }}>
                  {Object.entries(ROLE_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                </select>) : <span className="text-sm text-slate-500 flex-1">All access</span>}
              {s.role === 'staff' && <button className="btn-ghost shrink-0" onClick={() => toggle(s)}>{s.is_active ? 'Deactivate' : 'Reactivate'}</button>}
            </div>
            {!s.is_active && <p className="text-xs text-red-300 mt-2">Deactivated</p>}
          </div>
        ))}
        {!data?.results.length && <div className="glass"><Empty>No staff yet.</Empty></div>}
      </div>
      <div className="glass overflow-x-auto hidden md:block">
        <table className="w-full min-w-[700px]">
          <thead><tr className="border-b border-white/10"><th className="th">Name</th><th className="th">Username</th><th className="th">Role</th><th className="th">Job</th><th className="th">Status</th><th className="th" /></tr></thead>
          <tbody>
            {data?.results.map((s) => (
              <tr key={s.id} className="border-b border-white/5">
                <td className="td font-medium">{s.name}</td><td className="td text-slate-400">{s.username}</td>
                <td className="td"><Badge kind={s.role === 'admin' ? 'delivered' : 'confirmed'}>{s.role}</Badge></td>
                <td className="td">{s.role === 'staff' ? (
                  <select className="input !w-auto !py-1.5" aria-label="Job" value={s.staff_role} onChange={async (e) => { await api(`/staff/${s.id}/`, { method: 'PATCH', body: { staff_role: e.target.value } }); reload() }}>
                    {Object.entries(ROLE_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                  </select>) : <span className="text-slate-500">All access</span>}</td>
                <td className="td">{s.is_active ? 'Active' : <span className="text-red-300">Deactivated</span>}</td>
                <td className="td text-right">{s.role === 'staff' && <button className="btn-ghost" onClick={() => toggle(s)}>{s.is_active ? 'Deactivate' : 'Reactivate'}</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!data?.results.length && <Empty>No staff yet.</Empty>}
      </div>
      <Modal open={!!form} onClose={() => setForm(null)} title="Add staff member">
        {form && (
          <form onSubmit={save} className="space-y-3">
            <ErrorNote msg={err} />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div><label className="label">First name</label><input className="input" required value={form.first_name} onChange={set('first_name')} /></div>
              <div><label className="label">Last name</label><input className="input" value={form.last_name} onChange={set('last_name')} /></div>
            </div>
            <div><label className="label">Job / role</label>
              <select className="input" required value={form.staff_role} onChange={set('staff_role')}>
                {Object.entries(ROLE_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
              <p className="text-xs text-slate-500 mt-1">Cashier: POS billing, products, customers. Online delivery: online orders only.</p></div>
            <div><label className="label">Username (their login)</label><input className="input" required autoComplete="off" value={form.username} onChange={set('username')} /></div>
            <div><label className="label">Email (optional)</label><input className="input" type="email" value={form.email} onChange={set('email')} /></div>
            <div><label className="label">Phone</label><input className="input" value={form.phone} onChange={set('phone')} /></div>
            <div><label className="label">Temporary password</label><input className="input" type="text" minLength={6} required value={form.password} onChange={set('password')} /></div>
            <button className="btn-primary w-full">Create staff account</button>
          </form>
        )}
      </Modal>
    </>
  )
}
