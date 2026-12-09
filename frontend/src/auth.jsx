import { createContext, useContext, useEffect, useState } from 'react'
import { api, getToken } from './api'

const Ctx = createContext(null)
export const useAuth = () => useContext(Ctx)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(!!getToken())

  useEffect(() => {
    if (!getToken()) return
    api('/auth/me/').then(setUser).catch(() => localStorage.removeItem('nm_token')).finally(() => setLoading(false))
  }, [])

  const finish = (d) => { localStorage.setItem('nm_token', d.access); setUser(d.user); return d.user }
  // portal: 'staff' (admin + staff) or 'customer'
  const login = async (email, password, portal = 'staff') =>
    finish(await api(portal === 'staff' ? '/auth/staff-login/' : '/auth/customer-login/', { method: 'POST', body: portal === 'staff' ? { username: email, password } : { email, password, base_url: location.origin } }))
  // register only sends the email code; the account is signed in after verifyEmail succeeds
  const register = (form) => api('/auth/register/', { method: 'POST', body: { ...form, base_url: location.origin } })
  const verifyEmail = async (email, otp) => finish(await api('/auth/verify-email/', { method: 'POST', body: { email, otp } }))
  const resendOtp = (email) => api('/auth/resend-otp/', { method: 'POST', body: { email, base_url: location.origin } })
  // one tap on the "Verify my email" button in the mail
  const verifyLink = async (token) => finish(await api('/auth/verify-link/', { method: 'POST', body: { token } }))
  const logout = () => { localStorage.removeItem('nm_token'); setUser(null) }

  return <Ctx.Provider value={{ user, loading, login, register, verifyEmail, resendOtp, verifyLink, logout, isAdmin: user?.role === 'admin' }}>{children}</Ctx.Provider>
}
