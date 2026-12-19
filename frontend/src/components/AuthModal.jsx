import { useEffect, useState } from 'react'
import {
  AlertCircle,
  CheckCircle2,
  Cloud,
  Eye,
  EyeOff,
  Loader2,
  X,
} from 'lucide-react'
import { supabase } from '../lib/supabase'

export default function AuthModal({ isOpen, onClose, onAuthSuccess }) {
  const [mode, setMode] = useState('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    if (!isOpen) return

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, onClose])

  if (!isOpen) return null

  const switchMode = (nextMode) => {
    setMode(nextMode)
    setError('')
    setNotice('')
  }

  const handleClose = () => {
    setError('')
    setNotice('')
    onClose()
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!supabase || loading) return

    const trimmedEmail = email.trim()
    if (!trimmedEmail || !password) {
      setError('Please enter both your email and password.')
      return
    }
    if (mode === 'signup' && password.length < 6) {
      setError('Password must be at least 6 characters long.')
      return
    }

    setLoading(true)
    setError('')
    setNotice('')

    try {
      if (mode === 'signin') {
        const { data, error: signInError } = await supabase.auth.signInWithPassword({
          email: trimmedEmail,
          password,
        })
        if (signInError) {
          setError(signInError.message || 'Unable to sign in.')
          return
        }
        onAuthSuccess?.(data?.session ?? null)
        setEmail('')
        setPassword('')
        onClose()
      } else {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: trimmedEmail,
          password,
        })
        if (signUpError) {
          setError(signUpError.message || 'Unable to create account.')
          return
        }

        if (data?.session) {
          onAuthSuccess?.(data.session)
          setEmail('')
          setPassword('')
          onClose()
        } else {
          setNotice(
            'Account created! Check your email to confirm your address, then sign in.',
          )
          setMode('signin')
          setPassword('')
        }
      }
    } catch (err) {
      setError(
        err instanceof Error && err.message
          ? err.message
          : 'Authentication request failed.',
      )
    } finally {
      setLoading(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      {/* Backdrop */}
      <div
        onClick={handleClose}
        className="fixed inset-0 bg-[#070B16]/80 backdrop-blur-xs transition-opacity"
      />

      {/* Panel */}
      <div className="relative z-10 w-full max-w-md overflow-hidden rounded-2xl border border-[#F4EDED]/[0.14] bg-[#14213D] shadow-[0_24px_80px_-16px_rgba(0,0,0,0.65)] animate-fade-up">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#F4EDED]/[0.1] px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FF6B5B]/15 text-[#FF6B5B]">
              <Cloud className="h-4 w-4" />
            </div>
            <div>
              <h2
                id="auth-modal-title"
                className="text-sm font-semibold tracking-wide text-[#F4EDED]"
              >
                {mode === 'signin' ? 'Sign In' : 'Create Account'}
              </h2>
              <p className="text-[11px] text-[#F4EDED]/60">
                Sync conversations across devices
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            aria-label="Close sign in dialog"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#F4EDED]/60 transition hover:bg-[#F4EDED]/[0.08] hover:text-[#F4EDED]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Mode toggle */}
        <div className="px-5 pt-4">
          <div className="grid grid-cols-2 gap-1 rounded-xl border border-[#F4EDED]/[0.1] bg-[#0D1528]/70 p-1">
            <button
              type="button"
              onClick={() => switchMode('signin')}
              className={`rounded-lg py-1.5 text-xs font-semibold transition ${
                mode === 'signin'
                  ? 'bg-[#FF6B5B]/20 text-[#F4EDED] shadow-[inset_0_0_0_1px_rgba(255,107,91,0.45)]'
                  : 'text-[#F4EDED]/55 hover:text-[#F4EDED]'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => switchMode('signup')}
              className={`rounded-lg py-1.5 text-xs font-semibold transition ${
                mode === 'signup'
                  ? 'bg-[#FF6B5B]/20 text-[#F4EDED] shadow-[inset_0_0_0_1px_rgba(255,107,91,0.45)]'
                  : 'text-[#F4EDED]/55 hover:text-[#F4EDED]'
              }`}
            >
              Sign Up
            </button>
          </div>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-[#FF6B5B]/35 bg-[#FF6B5B]/12 px-3 py-2.5 text-xs text-[#F4EDED]">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#FF6B5B]" />
              <span>{error}</span>
            </div>
          )}

          {notice && (
            <div className="flex items-start gap-2 rounded-xl border border-emerald-400/30 bg-emerald-500/12 px-3 py-2.5 text-xs text-emerald-100">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-300" />
              <span>{notice}</span>
            </div>
          )}

          <div>
            <label
              htmlFor="auth-email"
              className="mb-1.5 block text-xs font-medium text-[#F4EDED]/80"
            >
              Email
            </label>
            <input
              id="auth-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="h-10 w-full rounded-xl border border-[#F4EDED]/[0.12] bg-[#0D1528]/80 px-3.5 text-base text-[#F4EDED] placeholder-[#F4EDED]/35 transition outline-none focus:border-[#FF6B5B]/70 focus:shadow-[0_0_0_2px_rgba(255,107,91,0.18)] sm:text-sm"
            />
          </div>

          <div>
            <label
              htmlFor="auth-password"
              className="mb-1.5 block text-xs font-medium text-[#F4EDED]/80"
            >
              Password
            </label>
            <div className="relative">
              <input
                id="auth-password"
                type={showPassword ? 'text' : 'password'}
                required
                minLength={mode === 'signup' ? 6 : undefined}
                autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={
                  mode === 'signup' ? 'At least 6 characters' : 'Enter your password'
                }
                className="h-10 w-full rounded-xl border border-[#F4EDED]/[0.12] bg-[#0D1528]/80 pr-10 pl-3.5 text-base text-[#F4EDED] placeholder-[#F4EDED]/35 transition outline-none focus:border-[#FF6B5B]/70 focus:shadow-[0_0_0_2px_rgba(255,107,91,0.18)] sm:text-sm"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-md p-1 text-[#F4EDED]/45 transition hover:text-[#F4EDED]"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#FF6B5B] text-xs font-semibold tracking-wide text-[#0D1528] transition hover:brightness-110 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            <span>
              {mode === 'signin'
                ? loading
                  ? 'Signing in…'
                  : 'Sign In'
                : loading
                  ? 'Creating account…'
                  : 'Create Account'}
            </span>
          </button>

          <p className="text-center text-[11px] text-[#F4EDED]/50">
            Local chats stay saved in your browser when signed out.
          </p>
        </form>
      </div>
    </div>
  )
}
