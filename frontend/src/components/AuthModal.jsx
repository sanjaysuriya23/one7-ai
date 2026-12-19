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
        className="fixed inset-0 bg-[#0C0204]/80 backdrop-blur-xs transition-opacity"
      />

      {/* Panel */}
      <div className="relative z-10 w-full max-w-md overflow-hidden rounded-2xl border border-[#FFF0DC]/[0.14] bg-[#1F080B] shadow-[0_24px_80px_-16px_rgba(0,0,0,0.65)] animate-fade-up">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#FFF0DC]/[0.1] px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#9E141F]/15 text-[#E06C75]">
              <Cloud className="h-4 w-4" />
            </div>
            <div>
              <h2
                id="auth-modal-title"
                className="text-sm font-semibold tracking-wide text-[#FFF0DC]"
              >
                {mode === 'signin' ? 'Sign In' : 'Create Account'}
              </h2>
              <p className="text-[11px] text-[#FFF0DC]/60">
                Sync conversations across devices
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            aria-label="Close sign in dialog"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#FFF0DC]/60 transition hover:bg-[#FFF0DC]/[0.08] hover:text-[#FFF0DC]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Mode toggle */}
        <div className="px-5 pt-4">
          <div className="grid grid-cols-2 gap-1 rounded-xl border border-[#FFF0DC]/[0.1] bg-[#120406]/70 p-1">
            <button
              type="button"
              onClick={() => switchMode('signin')}
              className={`rounded-lg py-1.5 text-xs font-semibold transition ${
                mode === 'signin'
                  ? 'bg-[#9E141F]/20 text-[#FFF0DC] shadow-[inset_0_0_0_1px_rgba(158,20,31,0.45)]'
                  : 'text-[#FFF0DC]/55 hover:text-[#FFF0DC]'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => switchMode('signup')}
              className={`rounded-lg py-1.5 text-xs font-semibold transition ${
                mode === 'signup'
                  ? 'bg-[#9E141F]/20 text-[#FFF0DC] shadow-[inset_0_0_0_1px_rgba(158,20,31,0.45)]'
                  : 'text-[#FFF0DC]/55 hover:text-[#FFF0DC]'
              }`}
            >
              Sign Up
            </button>
          </div>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-[#9E141F]/35 bg-[#9E141F]/12 px-3 py-2.5 text-xs text-[#FFF0DC]">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#E06C75]" />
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
              className="mb-1.5 block text-xs font-medium text-[#FFF0DC]/80"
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
              className="h-10 w-full rounded-xl border border-[#FFF0DC]/[0.12] bg-[#120406]/80 px-3.5 text-base text-[#FFF0DC] placeholder-[#FFF0DC]/35 transition outline-none focus:border-[#9E141F]/70 focus:shadow-[0_0_0_2px_rgba(158,20,31,0.18)] sm:text-sm"
            />
          </div>

          <div>
            <label
              htmlFor="auth-password"
              className="mb-1.5 block text-xs font-medium text-[#FFF0DC]/80"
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
                className="h-10 w-full rounded-xl border border-[#FFF0DC]/[0.12] bg-[#120406]/80 pr-10 pl-3.5 text-base text-[#FFF0DC] placeholder-[#FFF0DC]/35 transition outline-none focus:border-[#9E141F]/70 focus:shadow-[0_0_0_2px_rgba(158,20,31,0.18)] sm:text-sm"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-md p-1 text-[#FFF0DC]/45 transition hover:text-[#FFF0DC]"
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
            className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#790B13] text-xs font-semibold tracking-wide text-[#FFF0DC] transition hover:bg-[#9E141F] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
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

          <p className="text-center text-[11px] text-[#FFF0DC]/50">
            Local chats stay saved in your browser when signed out.
          </p>
        </form>
      </div>
    </div>
  )
}
