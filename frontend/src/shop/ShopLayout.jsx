import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { ChevronDown, Home, LogIn, MapPin, Navigation, Plus, ReceiptText, ShoppingBag, ShoppingCart, User } from 'lucide-react'
import { api, inrP, mediaUrl } from '../api'
import { useAuth } from '../auth.jsx'
import Sheet from './Sheet.jsx'
import LocationPicker from './LocationPicker.jsx'

const Ctx = createContext(null)
export const useShop = () => useContext(Ctx)
const empty = { items: [], count: 0, total: 0, mrp_total: 0, savings: 0 }

export default function ShopLayout() {
  const { user } = useAuth()
  const nav = useNavigate()
  const { pathname } = useLocation()
  const [cart, setCart] = useState(empty)
  const [shop, setShop] = useState(null)
  const [addresses, setAddresses] = useState([])
  const [addrId, setAddrId] = useState(() => Number(localStorage.getItem('nm_addr')) || null)
  const [locOpen, setLocOpen] = useState(false)
  const [mapOpen, setMapOpen] = useState(false)
  const [toast, setToast] = useState('')
  const isCustomer = user?.role === 'customer'

  useEffect(() => { api('/shop/info/').then(setShop).catch(() => {}) }, [])
  useEffect(() => {
    if (!isCustomer) { setCart(empty); setAddresses([]); return }
    api('/shop/cart/').then(setCart).catch(() => {})
    api('/shop/addresses/').then(setAddresses).catch(() => {})
  }, [isCustomer])
  useEffect(() => { if (shop?.name) document.title = shop.name }, [shop])

  const addr = useMemo(() => addresses.find((a) => a.id === addrId) || addresses[0] || null, [addresses, addrId])
  const selectAddr = (id) => { setAddrId(id); localStorage.setItem('nm_addr', id) }
  const say = useCallback((m) => { setToast(m); setTimeout(() => setToast(''), 2600) }, [])

  // Set the quantity of one option of a product (packId null = loose). 0 removes it. Guests are sent to sign in.
  const setQty = useCallback(async (productId, packId, quantity) => {
    if (!isCustomer) { nav('/shop/login'); return false }
    try { setCart(await api('/shop/cart/', { method: 'PUT', body: { product: productId, pack: packId, quantity } })); return true }
    catch (e) { say(e.message); return false }
  }, [isCustomer, nav, say])
  const qtyOf = useCallback((productId, packId) => Number(cart.items.find((i) => i.product === productId && (i.pack ?? null) === (packId ?? null))?.quantity || 0), [cart])
  const openLocation = () => (isCustomer ? setLocOpen(true) : nav('/shop/login'))

  const tab = ({ isActive }) => `flex flex-col items-center gap-0.5 text-[11px] font-bold ${isActive ? 'text-brand-700' : 'text-slate-400'}`
  const dtab = ({ isActive }) => `text-sm font-bold transition ${isActive ? 'text-white' : 'text-brand-100 hover:text-white'}`
  const onCart = pathname.startsWith('/shop/cart')

  return (
    <Ctx.Provider value={{ cart, setCart, setQty, qtyOf, shop, addresses, addr, selectAddr, reloadAddresses: () => api('/shop/addresses/').then(setAddresses), openLocation, openMap: () => setMapOpen(true), say }}>
      <div className="shop-root pb-36 md:pb-10">
        <header className="sticky top-0 z-40 bg-gradient-to-r from-brand-700 to-brand-600 text-white shadow-md" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
          <div className="max-w-6xl mx-auto px-4 h-16 flex items-center gap-3 md:gap-6">
            <Link to="/shop" className="hidden md:flex items-center gap-2 font-extrabold text-lg shrink-0">
              {shop?.logo ? <img src={mediaUrl(shop.logo)} alt="" className="h-8 w-8 rounded-lg bg-white object-contain" /> : <span className="grid place-items-center h-8 w-8 rounded-lg bg-sun-500 text-brand-900"><ShoppingBag size={18} /></span>}{shop?.name || 'Namma Mart'}
            </Link>
            <button onClick={openLocation} className="flex-1 min-w-0 text-left" aria-label="Choose delivery location">
              <p className="text-[11px] font-semibold text-brand-100 flex items-center gap-1">Deliver to <ChevronDown size={12} /></p>
              <p className="font-extrabold text-sm truncate flex items-center gap-1.5"><MapPin size={15} className="shrink-0 text-sun-400" />
                {addr ? `${addr.label || 'Home'} · ${addr.address}` : isCustomer ? 'Add delivery location' : 'Sign in to set location'}</p>
            </button>
            <nav className="hidden md:flex gap-6 items-center">
              <NavLink to="/shop" end className={dtab}>Shop</NavLink>
              {isCustomer && <NavLink to="/shop/orders" className={dtab}>My orders</NavLink>}
              {isCustomer && <NavLink to="/shop/account" className={dtab}>Account</NavLink>}
            </nav>
            <Link to="/shop/cart" className="relative h-10 w-10 md:w-auto md:px-4 grid place-items-center rounded-full md:rounded-xl bg-white/15 hover:bg-white/25 md:flex md:gap-2 text-sm font-bold" aria-label={`Cart, ${cart.count} items`}>
              <ShoppingCart size={19} /><span className="hidden md:inline">{cart.count ? inrP(cart.total) : 'Cart'}</span>
              <AnimatePresence mode="popLayout">
                {cart.count > 0 && <motion.span key={cart.count} initial={{ scale: 0.4 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 15 }}
                  className="absolute -top-1 -right-1 min-w-[20px] h-5 px-1 rounded-full bg-sun-500 text-brand-900 text-xs font-extrabold grid place-items-center">{cart.count}</motion.span>}
              </AnimatePresence>
            </Link>
            {!isCustomer && <Link to="/shop/login" className="hidden md:inline-flex sbtn bg-white text-brand-700 !py-2"><LogIn size={16} /> Sign in</Link>}
          </div>
        </header>

        <main className="max-w-6xl mx-auto px-4 py-4 md:py-6"><Outlet /></main>

        <footer className="max-w-6xl mx-auto px-4 pb-6 text-xs text-slate-400 text-center md:text-left">
          <p className="font-semibold text-slate-500">{shop?.name || 'Namma Mart'}{shop?.phone ? ` · ${shop.phone}` : ''}</p>
          {shop?.address && <p>{shop.address}</p>}
          <p className="mt-1"><Link to="/login" className="hover:text-slate-600">Staff sign in</Link></p>
        </footer>

        {/* floating cart bar, like quick-commerce apps */}
        <AnimatePresence>
          {cart.count > 0 && !onCart && (
            <motion.div initial={{ y: 80, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 80, opacity: 0 }} className="fixed z-40 inset-x-3 md:inset-x-auto md:right-6 md:w-96 bottom-[76px] md:bottom-6">
              <Link to="/shop/cart" className="flex items-center justify-between rounded-2xl bg-brand-600 text-white px-4 py-3 shadow-xl shadow-brand-900/30">
                <span className="font-extrabold">{cart.count} item{cart.count === 1 ? '' : 's'} · {inrP(cart.total)}{cart.savings > 0 && <span className="block text-xs font-semibold text-brand-100">You save {inrP(cart.savings)}</span>}</span>
                <span className="font-extrabold flex items-center gap-1">View cart <ShoppingCart size={16} /></span>
              </Link>
            </motion.div>
          )}
        </AnimatePresence>

        <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white shadow-nav border-t border-slate-100 safe-b" aria-label="Main">
          <div className="grid grid-cols-4 h-16 items-center">
            <NavLink to="/shop" end className={tab}><Home size={21} />Home</NavLink>
            <NavLink to="/shop/orders" className={tab}><ReceiptText size={21} />Orders</NavLink>
            <NavLink to="/shop/cart" className={tab}><span className="relative"><ShoppingCart size={21} />{cart.count > 0 && <span className="absolute -top-2 -right-3 min-w-[17px] h-[17px] px-1 rounded-full bg-brand-600 text-white text-[10px] grid place-items-center">{cart.count}</span>}</span>Cart</NavLink>
            <NavLink to={isCustomer ? '/shop/account' : '/shop/login'} className={tab}><User size={21} />{isCustomer ? 'Account' : 'Sign in'}</NavLink>
          </div>
        </nav>

        <AnimatePresence>{toast && <motion.div initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ opacity: 0 }} role="status" className="fixed z-[80] left-1/2 -translate-x-1/2 bottom-36 md:bottom-24 max-w-[90vw] bg-slate-900 text-white text-sm font-semibold px-4 py-2.5 rounded-full shadow-xl">{toast}</motion.div>}</AnimatePresence>

        <Sheet open={locOpen} onClose={() => setLocOpen(false)} title="Choose delivery location">
          <button className="w-full flex items-center gap-3 rounded-2xl border border-brand-200 bg-brand-50 p-3.5 text-left mb-3" onClick={() => { setLocOpen(false); setMapOpen(true) }}>
            <span className="h-10 w-10 grid place-items-center rounded-full bg-brand-600 text-white"><Navigation size={18} /></span>
            <span><b className="text-brand-800">Use my current location</b><span className="block text-xs text-slate-500">Drop the pin exactly at your door</span></span>
          </button>
          {addresses.map((a) => (
            <button key={a.id} onClick={() => { selectAddr(a.id); setLocOpen(false) }} className={`w-full flex gap-3 items-start text-left rounded-2xl border p-3.5 mb-2 ${addr?.id === a.id ? 'border-brand-500 bg-brand-50' : 'border-slate-200'}`}>
              <MapPin size={18} className="mt-0.5 text-brand-600 shrink-0" />
              <span className="text-sm"><b>{a.label || 'Home'}</b><span className="block text-slate-500">{a.address}, {a.city} - {a.pincode}</span></span>
            </button>
          ))}
          <button className="sbtn-ghost w-full mt-1" onClick={() => { setLocOpen(false); setMapOpen(true) }}><Plus size={16} /> Add a new address on the map</button>
        </Sheet>
        {mapOpen && <LocationPicker onClose={() => setMapOpen(false)} onSaved={async (a) => { await api('/shop/addresses/').then(setAddresses); selectAddr(a.id); setMapOpen(false) }} />}
      </div>
    </Ctx.Provider>
  )
}
