import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { CheckCircle2, Loader2, XCircle } from 'lucide-react'
import { useAuth } from '../auth.jsx'

// Opened from the "Verify my email" button in the email (works on a phone, even in a different browser than sign-up)
export default function ShopVerify() {
  const [q] = useSearchParams()
  const { verifyLink } = useAuth()
  const nav = useNavigate()
  const [state, setState] = useState('working')
  const [msg, setMsg] = useState('')
  const once = useRef(false)

  useEffect(() => {
    if (once.current) return   // React dev mode runs effects twice, the link may be used only once
    once.current = true
    verifyLink(q.get('t'))
      .then(() => { setState('ok'); setTimeout(() => nav('/shop', { replace: true }), 1600) })
      .catch((e) => { setState('bad'); setMsg(e.message) })
    // eslint-disable-next-line
  }, [])

  return (
    <div className="max-w-sm mx-auto text-center scard p-8 mt-6">
      {state === 'working' && <><Loader2 className="mx-auto animate-spin text-brand-600" size={44} /><h1 className="text-xl font-extrabold mt-4">Verifying your email…</h1></>}
      {state === 'ok' && <><CheckCircle2 className="mx-auto text-emerald-600" size={52} /><h1 className="text-xl font-extrabold mt-4">Email verified!</h1><p className="text-sm text-slate-500 mt-1">Taking you to the shop…</p></>}
      {state === 'bad' && <><XCircle className="mx-auto text-red-500" size={52} /><h1 className="text-xl font-extrabold mt-4">Could not verify</h1><p className="text-sm text-slate-500 mt-1 mb-5">{msg}</p>
        <Link to="/shop/login" className="sbtn-primary w-full">Go to sign in</Link></>}
    </div>
  )
}
