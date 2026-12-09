import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
<<<<<<< HEAD
import { LayoutDashboard, Package, ShoppingBag, Users, UserCog, LogOut, Leaf, ScanLine, Truck, CalendarClock, Wallet, Store, AlertTriangle, Menu, X, Settings as Cog } from 'lucide-react'
=======
import { LayoutDashboard, Package, ShoppingBag, Users, UserCog, LogOut, Leaf, ScanLine, Truck, CalendarClock, Wallet, Store, Menu, X, Settings as Cog } from 'lucide-react'
>>>>>>> f241df9a5e14a9258f90a9dc5095e9bb1760d9d7
import { useAuth } from '../auth.jsx'

const links = [
  { to: '', label: 'Dashboard', icon: LayoutDashboard, end: true, roles: ['admin', 'cashier'] },
  { to: '/pos', label: 'POS billing', icon: ScanLine, roles: ['admin', 'cashier'] },
  { to: '/orders', label: 'Online orders', icon: ShoppingBag, roles: ['admin', 'delivery'] },
  { to: '/products', label: 'Our products', icon: Package, roles: ['admin', 'cashier'] },
  { to: '/purchases', label: 'Purchases & vendors', icon: Truck, roles: ['admin'] },
  { to: '/selling', label: 'Selling products', icon: Store, roles: ['admin'] },
<<<<<<< HEAD
  { to: '/low-stock', label: 'Low stock', icon: AlertTriangle, roles: ['admin', 'cashier'] },
=======
>>>>>>> f241df9a5e14a9258f90a9dc5095e9bb1760d9d7
  { to: '/expiry', label: 'Expiry alerts', icon: CalendarClock, roles: ['admin', 'cashier'] },
  { to: '/customers', label: 'Customers', icon: Users, roles: ['admin', 'cashier'] },
  { to: '/finance', label: 'Income & expense', icon: Wallet, roles: ['admin'] },
  { to: '/staff', label: 'Staff', icon: UserCog, roles: ['admin'] },
  { to: '/settings', label: 'Shop & bill', icon: Cog, roles: ['admin'] },
]

export default function Layout() {
  const { user, logout, isAdmin } = useAuth()
  const { pathname } = useLocation()
  const [menu, setMenu] = useState(false)
  const base = isAdmin ? '/admin' : '/staff'
  const who = isAdmin ? 'admin' : user.staff_role
  const items = links.filter((l) => l.roles.includes(who))
  const current = items.find((l) => (l.end ? pathname === base + l.to : pathname.startsWith(base + l.to)))
  useEffect(() => setMenu(false), [pathname])
  useEffect(() => { document.body.style.overflow = menu ? 'hidden' : '' }, [menu])

  const Logo = () => (
    <div className="flex items-center gap-2.5">
      <span className="grid place-items-center h-9 w-9 rounded-xl bg-gradient-to-br from-accent-strong to-fuchsia-600 text-white shadow-glow"><Leaf size={19} /></span>
      <div><p className="font-semibold leading-tight">Namma Mart</p><p className="text-xs text-slate-400">{isAdmin ? 'Admin console' : who === 'delivery' ? 'Delivery console' : 'Cashier console'}</p></div>
    </div>
  )
  const Nav = ({ onGo }) => (
    <nav className="flex flex-col gap-1" aria-label="Main">
      {items.map(({ to, label, icon: Icon, end }) => (
        <NavLink key={to} to={base + to} end={end} onClick={onGo}
          className={({ isActive }) => `relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm whitespace-nowrap transition ${isActive ? 'text-accent-soft' : 'text-slate-400 hover:text-white hover:bg-white/5'}`}>
          {({ isActive }) => (
            <>
              {isActive && <motion.span layoutId={onGo ? undefined : 'nav-pill'} className="absolute inset-0 rounded-xl bg-accent/15 border border-accent/40" transition={{ type: 'spring', stiffness: 400, damping: 32 }} />}
              <Icon size={18} className="relative" /><span className="relative">{label}</span>
            </>
          )}
        </NavLink>
      ))}
    </nav>
  )
  const Who = () => (
    <div className="border-t border-white/10 pt-4">
      <p className="text-sm font-medium truncate">{user.name}</p>
      <p className="text-xs text-slate-500 truncate mb-3">{user.username}</p>
      <button onClick={logout} className="btn-ghost w-full"><LogOut size={16} /> Sign out</button>
    </div>
  )

  return (
    <div className="min-h-screen md:flex">
      {/* desktop sidebar */}
      <aside className="hidden md:flex md:flex-col md:w-64 md:h-screen md:sticky md:top-0 glass rounded-none border-0 border-r p-4 gap-2">
        <div className="px-2 py-3 mb-3"><Logo /></div>
        <div className="flex-1 overflow-y-auto"><Nav /></div>
        <Who />
      </aside>

      {/* phone top bar + slide-in menu */}
      <header className="md:hidden sticky top-0 z-30 flex items-center gap-3 px-4 h-14 bg-ink-950/90 backdrop-blur-xl border-b border-white/10" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
        <button onClick={() => setMenu(true)} aria-label="Open menu" aria-expanded={menu} className="h-10 w-10 -ml-2 grid place-items-center rounded-xl hover:bg-white/5"><Menu size={22} /></button>
        <p className="font-semibold flex-1 truncate">{current?.label || 'Namma Mart'}</p>
        <span className="grid place-items-center h-8 w-8 rounded-lg bg-gradient-to-br from-accent-strong to-fuchsia-600 text-white"><Leaf size={16} /></span>
      </header>
      <AnimatePresence>
        {menu && (
          <motion.div className="md:hidden fixed inset-0 z-50 bg-black/60" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setMenu(false)}>
            <motion.div role="dialog" aria-modal="true" aria-label="Menu" onClick={(e) => e.stopPropagation()} initial={{ x: '-100%' }} animate={{ x: 0 }} exit={{ x: '-100%' }} transition={{ type: 'spring', damping: 32, stiffness: 340 }}
              className="h-full w-[82%] max-w-[320px] bg-ink-900 border-r border-white/10 p-4 flex flex-col gap-3 overflow-y-auto">
              <div className="flex items-center justify-between"><Logo /><button onClick={() => setMenu(false)} aria-label="Close menu" className="h-9 w-9 grid place-items-center rounded-xl hover:bg-white/5"><X size={20} /></button></div>
              <div className="flex-1 mt-2"><Nav onGo={() => setMenu(false)} /></div>
              <Who />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <main className="flex-1 min-w-0 p-4 md:p-8">
        <motion.div key={pathname} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }}>
          <Outlet />
        </motion.div>
      </main>
    </div>
  )
}
