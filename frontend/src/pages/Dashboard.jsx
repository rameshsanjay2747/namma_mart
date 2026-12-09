import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { motion } from 'framer-motion'
import { Link } from 'react-router-dom'
<<<<<<< HEAD
import { ArrowUpRight } from 'lucide-react'
=======
>>>>>>> f241df9a5e14a9258f90a9dc5095e9bb1760d9d7
import { AlertTriangle, CalendarClock, Clock, IndianRupee, PiggyBank, ShoppingBag } from 'lucide-react'
import { api, inr } from '../api'
import { useAuth } from '../auth.jsx'
import { Badge, CountUp, Empty, ErrorNote, ExpiryBadge, PageHead, ProductImg, useFetch } from '../components/ui.jsx'
import { fmtDate } from '../api'

<<<<<<< HEAD
const Stat = ({ icon: Icon, label, value, prefix, i, to, alert }) => {
  const body = (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.07 }} whileHover={to ? { y: -4 } : undefined} whileTap={to ? { scale: 0.98 } : undefined}
      className={`glass p-5 h-full ${to ? 'cursor-pointer hover:border-accent/50 hover:shadow-glow transition' : ''} ${alert ? 'border-amber-400/40' : ''}`}>
      <div className="flex items-center justify-between text-slate-400 text-sm"><span>{label}</span>
        <span className={alert ? 'pulse-ring rounded-full p-1 bg-amber-400/10' : ''}><Icon size={18} className={alert ? 'text-amber-300' : 'text-neon'} /></span></div>
      <p className="text-2xl md:text-3xl font-semibold mt-2 md:mt-3"><CountUp value={value} prefix={prefix} /></p>
      {to && <p className="text-xs text-accent-soft mt-1 inline-flex items-center gap-1">View list <ArrowUpRight size={12} /></p>}
    </motion.div>
  )
  return to ? <Link to={to} aria-label={`${label}: ${value}. Open list`} className="block">{body}</Link> : body
}
=======
const Stat = ({ icon: Icon, label, value, prefix, i }) => (
  <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.07 }} className="glass p-5">
    <div className="flex items-center justify-between text-slate-400 text-sm"><span>{label}</span><Icon size={18} className="text-neon" /></div>
    <p className="text-2xl md:text-3xl font-semibold mt-2 md:mt-3"><CountUp value={value} prefix={prefix} /></p>
  </motion.div>
)
>>>>>>> f241df9a5e14a9258f90a9dc5095e9bb1760d9d7

export default function Dashboard() {
  const { user, isAdmin } = useAuth()
  const { data: d, error, loading } = useFetch(() => api('/dashboard/summary/'))
  if (loading) return <p className="text-slate-400">Loading dashboard…</p>
  if (error) return <ErrorNote msg={error} />

  const stats = [
    { icon: IndianRupee, label: "Today's sales", value: d.today_sales, prefix: '₹' },
    { icon: ShoppingBag, label: "Today's orders", value: d.today_orders },
<<<<<<< HEAD
    { icon: Clock, label: 'Waiting for confirmation', value: d.pending_orders, to: isAdmin ? '/admin/orders?status=pending' : undefined, alert: d.pending_orders > 0 },
    { icon: AlertTriangle, label: 'Low-stock items', value: d.low_stock_count, to: `${isAdmin ? '/admin' : '/staff'}/low-stock`, alert: d.low_stock_count > 0 },
=======
    { icon: Clock, label: 'Waiting for confirmation', value: d.pending_orders },
    { icon: AlertTriangle, label: 'Low-stock items', value: d.low_stock_count },
>>>>>>> f241df9a5e14a9258f90a9dc5095e9bb1760d9d7
    { icon: PiggyBank, label: 'Saved for customers today', value: d.savings_today, prefix: '₹' },
  ]
  if (isAdmin) stats.splice(1, 0, { icon: IndianRupee, label: 'This month', value: d.month_sales, prefix: '₹' })
  const monthTotal = d.online_total + d.pos_total || 1

  return (
    <>
      <PageHead title={`Hi ${user.first_name || 'there'}`} sub={isAdmin ? 'How the store is doing across online orders and the counter.' : 'Your shift at a glance.'} />
      {d.expiry_alert_count > 0 && (
        <div className="glass border-amber-400/30 bg-amber-400/[0.05] p-5 mb-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h2 className="font-medium flex items-center gap-2"><CalendarClock size={18} className="text-gold" /> Alert me: expiry dates <span className="text-sm text-gold">({d.expiry_alert_count}{d.expired_count ? `, ${d.expired_count} expired` : ''})</span></h2>
            <Link to={`${isAdmin ? '/admin' : '/staff'}/expiry`} className="btn-ghost !py-1.5 text-xs">{isAdmin ? 'Sell to wholesale / write off' : 'See all'}</Link>
          </div>
          <div className="grid gap-2 md:grid-cols-2">
            {d.expiry_alerts.map((b) => (
              <div key={b.id} className="flex items-center gap-3 rounded-xl bg-black/20 p-2.5">
                <ProductImg src={b.image} emoji={b.emoji} name={b.product_name} className="h-10 w-10 rounded-lg shrink-0" textSize="text-xl" />
                <div className="flex-1 min-w-0"><p className="text-sm font-medium truncate">{b.product_name}</p><p className="text-xs text-slate-400">{b.remaining_text} · expires {fmtDate(b.expiry_date)}</p></div>
                <ExpiryBadge state={b.state} days={b.days_left} />
              </div>
            ))}
          </div>
        </div>
      )}
      <div className={`grid grid-cols-2 gap-3 md:gap-4 ${isAdmin ? 'xl:grid-cols-3' : 'xl:grid-cols-3'}`}>
        {stats.map((s, i) => <Stat key={s.label} {...s} i={i} />)}
      </div>

      {isAdmin && (
        <div className="grid gap-4 lg:grid-cols-3 mt-4">
          <div className="glass p-5 lg:col-span-2">
            <h2 className="font-medium mb-4">Sales, last 7 days</h2>
            <div className="h-64">
              <ResponsiveContainer>
                <AreaChart data={d.chart}>
                  <defs>
                    <linearGradient id="g1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#a78bfa" stopOpacity={0.5} /><stop offset="1" stopColor="#a78bfa" stopOpacity={0} /></linearGradient>
                    <linearGradient id="g2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fbbf24" stopOpacity={0.4} /><stop offset="1" stopColor="#fbbf24" stopOpacity={0} /></linearGradient>
                  </defs>
                  <CartesianGrid stroke="rgba(255,255,255,.06)" vertical={false} />
                  <XAxis dataKey="date" stroke="#64748b" fontSize={12} tickLine={false} axisLine={false} />
                  <YAxis stroke="#64748b" fontSize={12} tickLine={false} axisLine={false} width={48} />
                  <Tooltip contentStyle={{ background: '#07140d', border: '1px solid rgba(255,255,255,.1)', borderRadius: 12 }} formatter={(v) => inr(v)} />
                  <Area type="monotone" dataKey="pos" name="Counter (POS)" stroke="#a78bfa" fill="url(#g1)" strokeWidth={2} />
                  <Area type="monotone" dataKey="online" name="Online" stroke="#fbbf24" fill="url(#g2)" strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
          <div className="glass p-5">
            <h2 className="font-medium mb-4">This month: online vs counter</h2>
            {[['Counter (POS)', d.pos_total, 'bg-accent'], ['Online', d.online_total, 'bg-sun-400']].map(([n, v, c]) => (
              <div key={n} className="mb-5">
                <div className="flex justify-between text-sm mb-2"><span>{n}</span><span>{inr(v)}</span></div>
                <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                  <motion.div className={`h-full ${c}`} initial={{ width: 0 }} animate={{ width: `${(v / monthTotal) * 100}%` }} transition={{ duration: 0.9 }} />
                </div>
              </div>
            ))}
            <h3 className="text-sm text-slate-400 mt-6 mb-2">Best sellers</h3>
            {d.top_products.length ? d.top_products.map((t) => (
              <div key={t.name} className="flex justify-between text-sm py-1.5 border-b border-white/5"><span>{t.name}</span><span className="text-slate-400">{inr(t.revenue)} · {t.orders} bills</span></div>
            )) : <Empty>No sales yet.</Empty>}
          </div>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-3 mt-4">
        <div className="glass p-5">
<<<<<<< HEAD
          <div className="flex items-center justify-between mb-3"><h2 className="font-medium">Running low</h2><Link to={`${isAdmin ? '/admin' : '/staff'}/low-stock`} className="btn-ghost !py-1 text-xs">See all</Link></div>
=======
          <h2 className="font-medium mb-3">Running low</h2>
>>>>>>> f241df9a5e14a9258f90a9dc5095e9bb1760d9d7
          {d.low_stock.length ? d.low_stock.map((p) => (
            <div key={p.id} className="flex justify-between text-sm py-2 border-b border-white/5">
              <span>{p.name}</span><span className={Number(p.stock) <= 0 ? 'text-red-300' : 'text-amber-300'}>{Number(p.stock) <= 0 ? 'Out of stock' : `${p.stock_text} left`}</span>
            </div>
          )) : <Empty>Everything is well stocked.</Empty>}
        </div>
        <div className="glass p-5 lg:col-span-2">
          <h2 className="font-medium mb-3">Latest orders</h2>
          {d.recent_orders.map((o) => (
            <div key={o.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2.5 border-b border-white/5 text-sm">
              <span className="text-slate-400 w-12">#{o.id}</span>
              <span className="flex-1 min-w-[110px] truncate">{o.customer_name}</span>
              <Badge kind={o.order_type}>{o.order_type === 'pos' ? 'Counter' : 'Online'}</Badge>
              <Badge kind={o.status} />
              <span className="ml-auto font-medium">{inr(o.total_amount)}</span>
            </div>
          ))}
          {!d.recent_orders.length && <Empty>No orders yet.</Empty>}
        </div>
      </div>
    </>
  )
}
