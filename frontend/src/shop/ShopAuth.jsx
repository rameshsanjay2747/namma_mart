import { useEffect, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { MailCheck, ShoppingBag } from 'lucide-react'
import { useAuth } from '../auth.jsx'
import { ErrorNote } from '../components/ui.jsx'
import { useShop } from './ShopLayout.jsx'

export default function ShopAuth() {
  const { user, login, register, verifyEmail, resendOtp } = useAuth()
  const { shop } = useShop()
  const nav = useNavigate()
  const [mode, setMode] = useState('login')
  const [step, setStep] = useState('form')            // form -> verify (email code)
  const [f, setF] = useState({ name: '', email: '', phone: '', password: '' })
  const [otp, setOtp] = useState('')
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [dev, setDev] = useState('')
  const [busy, setBusy] = useState(false)
  const [wait, setWait] = useState(0)
  const [terminal, setTerminal] = useState(false)   // server is not set up to send real emails
  useEffect(() => { if (wait <= 0) return; const t = setTimeout(() => setWait(wait - 1), 1000); return () => clearTimeout(t) }, [wait])
  if (user?.role === 'customer') return <Navigate to="/shop" replace />
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })

  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setError('')
    try {
      if (mode === 'login') { await login(f.email, f.password, 'customer'); nav('/shop') }
      else { const r = await register(f); setInfo(r.detail); setTerminal(r.mail_mode === 'terminal'); setStep('verify'); setWait(30) }
    } catch (x) {
      if (x.data?.verify_required) { setInfo(x.data.detail || 'Please verify your email.'); setTerminal(x.data.mail_mode === 'terminal'); setStep('verify'); setWait(30) } else setError(x.message)
    } finally { setBusy(false) }
  }
  const verify = async (e) => {
    e.preventDefault(); setBusy(true); setError('')
    try { await verifyEmail(f.email.trim().toLowerCase(), otp); nav('/shop') } catch (x) { setError(x.message) } finally { setBusy(false) }
  }
  const resend = async () => {
    setError('')
    try { await resendOtp(f.email); setInfo('A new code is on its way.'); setWait(30) } catch (x) { setError(x.message) }
  }

  return (
    <div className="max-w-sm mx-auto">
      <div className="text-center mb-5">
        <span className="inline-grid place-items-center h-16 w-16 rounded-3xl bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-lg shadow-brand-600/30 mb-3"><ShoppingBag size={30} /></span>
        <h1 className="text-2xl font-extrabold">{step === 'verify' ? 'Verify your email' : mode === 'login' ? 'Welcome back' : `Join ${shop?.name || 'Namma Mart'}`}</h1>
        <p className="text-sm text-slate-500 mt-1">{step === 'verify' ? '' : mode === 'login' ? 'Sign in to order groceries' : 'Create an account in a minute'}</p>
      </div>

      {step === 'verify' ? (
        <motion.form id="otpform" onSubmit={verify} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="scard p-5 space-y-4">
          <div className="flex gap-3 items-start rounded-xl bg-brand-50 border border-brand-100 p-3"><MailCheck className="text-brand-600 shrink-0" /><p className="text-sm text-slate-600">{info || 'We sent a 6-digit code to'} <b className="text-slate-800 break-all">{f.email}</b>. Open the email on this phone and <b>tap “Verify my email”</b>, or type the code. Check spam if you do not see it.</p></div>
          {terminal && <p role="alert" className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2"><b>Shop owner note:</b> email sending is not set up yet, so no mail was sent. The code is printed in the server terminal. Add EMAIL_HOST_USER and EMAIL_HOST_PASSWORD in backend/.env (see README) to send real emails.</p>}
          {dev && <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2"><b>Developer note:</b> {dev}</p>}
          <ErrorNote msg={error} />
          <div><label className="slabel" htmlFor="otp">6-digit code</label>
            <input id="otp" className="sinput text-center text-2xl font-extrabold tracking-[0.5em]" inputMode="numeric" autoComplete="one-time-code" maxLength={6} required autoFocus placeholder="••••••" value={otp} onChange={(e) => { const v = e.target.value.replace(/\D/g, '').slice(0, 6); setOtp(v); if (v.length === 6) setTimeout(() => document.getElementById('otpform')?.requestSubmit(), 150) }} /></div>
          <button className="sbtn-primary w-full !py-3.5" disabled={busy || otp.length !== 6}>{busy ? 'Verifying…' : 'Verify & continue'}</button>
          <div className="flex justify-between text-sm">
            <button type="button" className="font-bold text-brand-700 disabled:text-slate-400" onClick={resend} disabled={wait > 0}>{wait > 0 ? `Resend code in ${wait}s` : 'Resend code'}</button>
            <button type="button" className="text-slate-500" onClick={() => { setStep('form'); setError(''); setOtp('') }}>Change email</button>
          </div>
        </motion.form>
      ) : (
        <motion.form onSubmit={submit} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="scard p-5">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 mb-5" role="tablist">
            {[['login', 'Sign in'], ['register', 'Create account']].map(([k, t]) => (
              <button type="button" key={k} role="tab" aria-selected={mode === k} onClick={() => { setMode(k); setError('') }} className={`sbtn !py-2 ${mode === k ? 'bg-white text-brand-700 shadow-sm' : 'text-slate-500'}`}>{t}</button>
            ))}
          </div>
          <ErrorNote msg={error} />
          {mode === 'register' && <>
            <label className="slabel" htmlFor="n">Full name</label><input id="n" className="sinput mb-3.5" required value={f.name} onChange={set('name')} autoComplete="name" />
            <label className="slabel" htmlFor="ph">Mobile number</label><input id="ph" className="sinput mb-3.5" inputMode="numeric" maxLength={10} placeholder="10 digits" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value.replace(/\D/g, '') })} autoComplete="tel" />
          </>}
          <label className="slabel" htmlFor="em">Email</label><input id="em" type="email" required className="sinput mb-3.5" value={f.email} onChange={set('email')} autoComplete="email" />
          <label className="slabel" htmlFor="pw">Password</label><input id="pw" type="password" required minLength={6} className="sinput mb-5" value={f.password} onChange={set('password')} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />
          <button className="sbtn-primary w-full !py-3.5" disabled={busy}>{busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Send verification code'}</button>
          {mode === 'register' && <p className="text-xs text-slate-400 mt-3 text-center">We will email a 6-digit code to confirm it is really you.</p>}
        </motion.form>
      )}
      <p className="text-xs text-slate-400 mt-5 text-center">Admin or staff? <Link to="/login" className="text-brand-700 font-bold">Sign in with your username</Link></p>
    </div>
  )
}
