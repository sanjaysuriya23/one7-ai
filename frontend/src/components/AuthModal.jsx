import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  X,
} from 'lucide-react'
import { supabase } from '../lib/supabase'

export default function AuthModal({
  isOpen,
  initialMode = 'signin',
  onClose,
  onAuthSuccess,
}) {
  const [mode, setMode] = useState(initialMode)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    if (!isOpen) return
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, onClose])

  if (!isOpen || typeof document === 'undefined') return null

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

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] flex flex-col justify-end pt-[max(1rem,env(safe-area-inset-top))] sm:items-center sm:justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div
        onClick={handleClose}
        className="fixed inset-0 bg-[var(--bg-backdrop)]"
      />

      <div className="relative z-10 w-full rounded-t-[28px] bg-[var(--bg-sidebar)] pb-[max(1.25rem,env(safe-area-inset-bottom))] animate-fade-up sm:max-w-sm sm:rounded-2xl sm:border sm:border-[var(--border-hairline)] sm:pb-0">
        <div className="flex justify-center pt-3 pb-1 sm:hidden">
          <span className="h-1 w-9 rounded-full bg-[var(--border-strong)]" />
        </div>

        <div className="flex items-center justify-between px-5 pt-3 pb-2">
          <h2
            id="auth-modal-title"
            className="text-[17px] font-semibold tracking-tight text-[var(--text-primary)]"
          >
            {mode === 'signin' ? 'Sign in' : 'Create account'}
          </h2>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close sign in dialog"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        <div className="px-5 pt-2">
          <div className="grid grid-cols-2 gap-1 rounded-full bg-[var(--bg-surface)] p-1">
            <button
              type="button"
              onClick={() => switchMode('signin')}
              className={`rounded-full py-2 text-xs font-semibold transition ${
                mode === 'signin'
                  ? 'bg-[var(--accent-pill-bg)] text-[var(--accent-pill-fg)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => switchMode('signup')}
              className={`rounded-full py-2 text-xs font-semibold transition ${
                mode === 'signup'
                  ? 'bg-[var(--accent-pill-bg)] text-[var(--accent-pill-fg)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              Sign Up
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5 p-5">
          {error && (
            <div className="flex items-start gap-2 rounded-xl bg-[var(--bg-surface)] px-3 py-2.5 text-xs text-[var(--text-primary)]">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {notice && (
            <div className="flex items-start gap-2 rounded-xl bg-[var(--bg-surface)] px-3 py-2.5 text-xs text-[var(--text-primary)]">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{notice}</span>
            </div>
          )}

          <input
            id="auth-email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email address"
            className="h-11 w-full rounded-xl bg-[var(--bg-surface)] px-4 text-base text-[var(--text-primary)] placeholder-[var(--text-muted)] outline-none sm:text-sm"
          />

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
                mode === 'signup' ? 'Password (min 6 characters)' : 'Password'
              }
              className="h-11 w-full rounded-xl bg-[var(--bg-surface)] pr-10 pl-4 text-base text-[var(--text-primary)] placeholder-[var(--text-muted)] outline-none sm:text-sm"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute top-1/2 right-3 -translate-y-1/2 rounded-full p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[var(--accent-pill-bg)] text-sm font-semibold text-[var(--accent-pill-fg)] transition hover:opacity-90 disabled:opacity-50"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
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

          <p className="text-center text-xs text-[var(--text-muted)]">
            Chats stay saved on this device when signed out.
          </p>
        </form>
      </div>
    </div>,
    document.body,
  )
}
