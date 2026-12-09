import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Leaf } from 'lucide-react'
import { useAuth } from '../auth.jsx'
import { ErrorNote } from '../components/ui.jsx'

export default function Login() {
  const { user, login } = useAuth()
  const nav = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  if (user?.role === 'admin' || user?.role === 'staff') return <Navigate to="/" replace />

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true); setError('')
    try { const u = await login(email, password, 'staff'); nav(u.role === 'admin' ? '/admin' : '/staff') }
    catch (err) { setError(err.message) } finally { setBusy(false) }
  }

  return (
    <div className="min-h-screen grid place-items-center p-4">
      <motion.form onSubmit={submit} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="glass w-full max-w-sm p-5 sm:p-8">
        <span className="grid place-items-center h-12 w-12 rounded-2xl bg-gradient-to-br from-accent-strong to-fuchsia-600 text-white shadow-glow mb-5"><Leaf /></span>
        <h1 className="text-2xl font-semibold">Staff sign in</h1>
        <p className="text-sm text-slate-400 mt-1 mb-6">Admin, cashier and delivery staff sign in here. You'll land on the right page for your role.</p>
        <ErrorNote msg={error} />
        <label className="label" htmlFor="e">Username</label>
        <input id="e" className="input mb-4" type="text" required autoFocus autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="admin" />
        <label className="label" htmlFor="p">Password</label>
        <input id="p" className="input mb-6" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        <button className="btn-primary w-full" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
        <p className="text-xs text-slate-500 mt-5 text-center">Shopping instead? <Link to="/shop/login" className="text-accent-soft hover:underline">Customer sign in</Link></p>
      </motion.form>
    </div>
  )
}
