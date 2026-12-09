import { useState } from 'react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ArrowDownCircle, ArrowUpCircle, HandCoins, Plus, Trash2, Wallet } from 'lucide-react'
import { addDays, api, fmtDate, inr, inrFull, todayISO } from '../api'
import { Empty, ErrorNote, Modal, PageHead, useFetch } from '../components/ui.jsx'

const first = (iso) => iso.slice(0, 8) + '01'
const RANGES = () => {
  const t = todayISO(), m1 = first(t), lastEnd = addDays(m1, -1)
  return [['Today', t, t], ['Last 7 days', addDays(t, -6), t], ['This month', m1, t], ['Last month', first(lastEnd), lastEnd]]
}
const METHODS = [['cash', 'Cash'], ['upi', 'UPI'], ['bank', 'Bank'], ['cheque', 'Cheque']]

function Parts({ title, rows, tone }) {
  const max = Math.max(...rows.map((r) => Number(r.amount)), 1)
  return (
    <div className="glass p-5">
      <h2 className="font-medium mb-3">{title}</h2>
      {rows.filter((r) => Number(r.amount) > 0).map((r) => (
        <div key={r.name} className="mb-3">
          <div className="flex justify-between text-sm mb-1"><span>{r.name}</span><span className="text-slate-300">{inrFull(r.amount)}</span></div>
          <div className="h-2 rounded-full bg-white/5 overflow-hidden"><div className={`h-full rounded-full ${tone}`} style={{ width: `${(Number(r.amount) / max) * 100}%` }} /></div>
        </div>
      ))}
      {!rows.some((r) => Number(r.amount) > 0) && <Empty>Nothing in this period.</Empty>}
    </div>
  )
}

export default function Finance() {
  const [range, setRange] = useState(() => RANGES()[2].slice(1))
  const [view, setView] = useState('all')
  const [form, setForm] = useState(null)
  const [err, setErr] = useState('')
  const { data: d, loading, error, reload } = useFetch(() => api('/finance/summary/', { params: { from: range[0], to: range[1] } }), [range[0], range[1]])

  const open = (kind) => { setErr(''); setForm({ kind, category: '', amount: '', date: todayISO(), method: 'cash', note: '' }) }
  const save = async (e) => {
    e.preventDefault(); setErr('')
    try { await api('/finance/entries/', { method: 'POST', body: form }); setForm(null); reload() } catch (x) { setErr(x.message) }
  }
  const del = async (r) => { if (confirm(`Delete this ${r.kind} entry (${inrFull(r.amount)})?`)) { await api(`/finance/entries/${r.entry_id}/`, { method: 'DELETE' }); reload() } }
  const rows = (d?.statement || []).filter((r) => view === 'all' || r.kind === view)
  const profit = Number(d?.profit || 0)

  return (
    <>
      <PageHead title="Income & expense" sub="Sales, wholesale and stock payments come in automatically. Add rent, salary, electricity and other costs yourself.">
        <button className="btn-ghost" onClick={() => open('income')}><ArrowDownCircle size={16} /> Add income</button>
        <button className="btn-primary" onClick={() => open('expense')}><Plus size={16} /> Add expense</button>
      </PageHead>

      <div className="flex flex-wrap items-center gap-2 mb-4">
        {RANGES().map(([l, a, b]) => <button key={l} onClick={() => setRange([a, b])} className={`${range[0] === a && range[1] === b ? 'btn-primary' : 'btn-ghost'} !py-1.5 text-xs`}>{l}</button>)}
        <input type="date" aria-label="From" className="input !w-auto !py-1.5 text-xs" max={range[1]} value={range[0]} onChange={(e) => e.target.value && setRange([e.target.value, range[1]])} />
        <span className="text-slate-500 text-xs">to</span>
        <input type="date" aria-label="To" className="input !w-auto !py-1.5 text-xs" min={range[0]} max={todayISO()} value={range[1]} onChange={(e) => e.target.value && setRange([range[0], e.target.value])} />
      </div>
      <ErrorNote msg={error} />

      {d && (
        <>
          <div className="grid gap-4 sm:grid-cols-3 mb-4">
            <div className="glass p-5"><p className="text-sm text-slate-400 flex items-center gap-2"><ArrowDownCircle size={16} className="text-neon" /> Income</p><p className="text-3xl font-semibold mt-2 text-neon">{inr(d.income)}</p></div>
            <div className="glass p-5"><p className="text-sm text-slate-400 flex items-center gap-2"><ArrowUpCircle size={16} className="text-red-300" /> Expense</p><p className="text-3xl font-semibold mt-2 text-red-300">{inr(d.expense)}</p></div>
            <div className={`glass p-5 ${profit >= 0 ? 'border-neon/30' : 'border-red-400/30'}`}><p className="text-sm text-slate-400 flex items-center gap-2"><Wallet size={16} /> {profit >= 0 ? 'Profit' : 'Loss'}</p>
              <p className={`text-3xl font-semibold mt-2 ${profit >= 0 ? 'text-neon' : 'text-red-300'}`}>{profit < 0 && '-'}{inr(Math.abs(profit))}</p></div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 mb-4">
            <div className="glass p-4 flex items-center gap-3"><HandCoins className="text-gold shrink-0" /><div><p className="text-xs text-slate-400">Customers still owe you (Kadan / unpaid bills)</p><p className="font-semibold text-gold">{inrFull(d.pending_from_customers)}</p></div></div>
            <div className="glass p-4 flex items-center gap-3"><HandCoins className="text-sky-300 shrink-0" /><div><p className="text-xs text-slate-400">You still owe vendors</p><p className="font-semibold text-sky-300">{inrFull(d.pending_to_vendors)}</p></div></div>
          </div>

          <div className="glass p-5 mb-4">
            <h2 className="font-medium mb-3">Money in vs out, per day</h2>
            <div className="h-56" role="img" aria-label="Daily income and expense chart">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={d.daily.map((x) => ({ ...x, income: Number(x.income), expense: Number(x.expense), label: x.date.slice(8) + '/' + x.date.slice(5, 7) }))}>
                  <CartesianGrid stroke="rgba(255,255,255,.06)" vertical={false} />
                  <XAxis dataKey="label" stroke="#64748b" fontSize={11} interval="preserveStartEnd" />
                  <YAxis stroke="#64748b" fontSize={11} width={48} />
                  <Tooltip contentStyle={{ background: '#0c1226', border: '1px solid #ffffff1a', borderRadius: 12 }} formatter={(v) => inrFull(v)} />
                  <Bar dataKey="income" name="Income" fill="#2ee6a6" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="expense" name="Expense" fill="#f87171" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-2 mb-4">
            <Parts title="Where the income came from" rows={d.income_parts} tone="bg-neon" />
            <Parts title="Where the money went" rows={d.expense_parts} tone="bg-red-400" />
          </div>

          <div className="glass p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h2 className="font-medium">Statement</h2>
              <div className="flex gap-2">{[['all', 'All'], ['income', 'Income'], ['expense', 'Expense']].map(([k, l]) => <button key={k} onClick={() => setView(k)} className={`${view === k ? 'btn-primary' : 'btn-ghost'} !py-1 !px-3 text-xs`}>{l}</button>)}</div>
            </div>
            <div className="divide-y divide-white/5">
              {rows.map((r, i) => (
                <div key={i} className="flex items-center gap-3 py-2.5 text-sm">
                  <span className={`h-8 w-8 rounded-full grid place-items-center shrink-0 ${r.kind === 'income' ? 'bg-neon/10 text-neon' : 'bg-red-400/10 text-red-300'}`}>{r.kind === 'income' ? <ArrowDownCircle size={16} /> : <ArrowUpCircle size={16} />}</span>
                  <div className="flex-1 min-w-0"><p className="truncate">{r.source}{r.text ? <span className="text-slate-500"> · {r.text}</span> : ''}</p><p className="text-xs text-slate-500">{fmtDate(r.date)}{r.method ? ` · ${r.method}` : ''}</p></div>
                  <span className={`font-medium ${r.kind === 'income' ? 'text-neon' : 'text-red-300'}`}>{r.kind === 'income' ? '+' : '-'}{inrFull(r.amount)}</span>
                  {r.entry_id ? <button aria-label="Delete entry" className="text-slate-500 hover:text-red-300" onClick={() => del(r)}><Trash2 size={15} /></button> : <span className="w-[15px]" />}
                </div>
              ))}
              {!rows.length && !loading && <Empty>No money moved in this period.</Empty>}
            </div>
            {d.statement.length >= 300 && <p className="text-xs text-slate-500 mt-3">Showing the latest 300 entries. Pick a shorter date range to see the rest.</p>}
          </div>
        </>
      )}

      <Modal open={!!form} onClose={() => setForm(null)} title={form?.kind === 'income' ? 'Add income' : 'Add expense'}>
        {form && (
          <form onSubmit={save} className="space-y-3">
            <ErrorNote msg={err} />
            <div><label className="label" htmlFor="fcat">Category</label>
              <select id="fcat" className="input" required value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                <option value="">Choose…</option>{(d?.categories[form.kind] || []).map((c) => <option key={c}>{c}</option>)}</select></div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="label" htmlFor="famt">Amount (₹)</label><input id="famt" className="input" type="number" min="0.01" step="0.01" required value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></div>
              <div><label className="label" htmlFor="fdate">Date</label><input id="fdate" className="input" type="date" required max={todayISO()} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></div>
            </div>
            <div><label className="label">Paid / received by</label>
              <div className="grid grid-cols-4 gap-2">{METHODS.map(([k, l]) => <button type="button" key={k} onClick={() => setForm({ ...form, method: k })} className={`btn border ${form.method === k ? 'border-accent text-accent-soft bg-accent/15' : 'border-white/10 text-slate-400'}`}>{l}</button>)}</div></div>
            <div><label className="label" htmlFor="fnote">Note (optional)</label><input id="fnote" className="input" maxLength={200} placeholder={form.kind === 'expense' ? 'e.g. December shop rent' : 'e.g. sold empty boxes'} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} /></div>
            <button className="btn-primary w-full">Save {form.kind}</button>
          </form>
        )}
      </Modal>
    </>
  )
}
