import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { useAuth } from './auth.jsx'
import Layout from './components/Layout.jsx'
import Login from './pages/Login.jsx'
import Dashboard from './pages/Dashboard.jsx'
import Products from './pages/Products.jsx'
import Orders from './pages/Orders.jsx'
import Customers from './pages/Customers.jsx'
import Staff from './pages/Staff.jsx'
import Pos from './pages/Pos.jsx'
import Purchases from './pages/Purchases.jsx'
import SellingProducts from './pages/SellingProducts.jsx'
<<<<<<< HEAD
import LowStock from './pages/LowStock.jsx'
=======
>>>>>>> f241df9a5e14a9258f90a9dc5095e9bb1760d9d7
import Expiry from './pages/Expiry.jsx'
import Settings from './pages/Settings.jsx'
import Finance from './pages/Finance.jsx'
import ShopLayout from './shop/ShopLayout.jsx'
import Shop from './shop/Shop.jsx'
import Cart from './shop/Cart.jsx'
import MyOrders from './shop/MyOrders.jsx'
import ShopAuth from './shop/ShopAuth.jsx'
import Account from './shop/Account.jsx'
import ShopVerify from './shop/ShopVerify.jsx'

const home = (u) => (!u ? '/shop' : u.role === 'admin' ? '/admin' : u.role === 'staff' ? '/staff' : '/shop')

function Guard({ role, children }) {
  const { user, loading } = useAuth()
  if (loading) return <div className="min-h-screen grid place-items-center text-slate-400">Loading…</div>
  if (!user) return <Navigate to={role === 'customer' ? '/shop/login' : '/login'} replace />
  if (user.role !== role) return <Navigate to={home(user)} replace />
  return children
}

// Staff accounts have a job: cashier (billing, products, customers) or delivery (online orders)
function Only({ staff, children }) {
  const { user } = useAuth()
  if (user.role === 'staff' && !staff.includes(user.staff_role)) return <Navigate to="/staff" replace />
  return children
}
function StaffHome() {
  const { user } = useAuth()
  return user.staff_role === 'delivery' ? <Navigate to="/staff/orders" replace /> : <Dashboard />
}

function Console({ role }) {
  return <Guard role={role}><Layout /></Guard>
}

export default function App() {
  const { user, loading } = useAuth()
  useLocation()
  return (
    <Routes>
      <Route path="/" element={loading ? null : <Navigate to={home(user)} replace />} />
      <Route path="/login" element={<Login />} />

      <Route path="/admin" element={<Console role="admin" />}>
        <Route index element={<Dashboard />} />
        <Route path="pos" element={<Pos />} />
        <Route path="orders" element={<Orders />} />
        <Route path="products" element={<Products />} />
        <Route path="purchases" element={<Purchases />} />
        <Route path="selling" element={<SellingProducts />} />
        <Route path="customers" element={<Customers />} />
<<<<<<< HEAD
        <Route path="low-stock" element={<LowStock />} />
=======
>>>>>>> f241df9a5e14a9258f90a9dc5095e9bb1760d9d7
        <Route path="expiry" element={<Expiry />} />
        <Route path="staff" element={<Staff />} />
        <Route path="finance" element={<Finance />} />
        <Route path="settings" element={<Settings />} />
      </Route>

      <Route path="/staff" element={<Console role="staff" />}>
        <Route index element={<StaffHome />} />
        <Route path="pos" element={<Only staff={['cashier']}><Pos /></Only>} />
        <Route path="orders" element={<Only staff={['delivery']}><Orders /></Only>} />
        <Route path="products" element={<Only staff={['cashier']}><Products /></Only>} />
<<<<<<< HEAD
        <Route path="low-stock" element={<Only staff={['cashier']}><LowStock /></Only>} />
=======
>>>>>>> f241df9a5e14a9258f90a9dc5095e9bb1760d9d7
        <Route path="expiry" element={<Only staff={['cashier']}><Expiry /></Only>} />
        <Route path="customers" element={<Only staff={['cashier']}><Customers /></Only>} />
      </Route>

      <Route path="/shop" element={<ShopLayout />}>
        <Route index element={<Shop />} />
        <Route path="login" element={<ShopAuth />} />
        <Route path="verify" element={<ShopVerify />} />
        <Route path="cart" element={<Guard role="customer"><Cart /></Guard>} />
        <Route path="orders" element={<Guard role="customer"><MyOrders /></Guard>} />
        <Route path="account" element={<Guard role="customer"><Account /></Guard>} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
