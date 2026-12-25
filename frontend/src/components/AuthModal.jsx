import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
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
      if (e.key === 'Escape') {
        onClose()
      }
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
      className="fixed inset-0 z-[9999] flex items-center justify-center p-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      {/* Backdrop */}
      <div
        onClick={handleClose}
        className="fixed inset-0 bg-[var(--bg-backdrop)] transition-opacity"
      />

      {/* Panel */}
      <div className="relative z-10 w-full max-w-md overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-sidebar)] animate-fade-up">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--bg-surface)] text-[var(--text-primary)]">
              <Cloud className="h-4 w-4" />
            </div>
            <div>
              <h2
                id="auth-modal-title"
                className="text-sm font-semibold tracking-wide text-[var(--text-primary)]"
              >
                {mode === 'signin' ? 'Sign In' : 'Create Account'}
              </h2>
              <p className="text-[11px] text-[var(--text-muted)]">
                Sync conversations across devices
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            aria-label="Close sign in dialog"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Mode toggle */}
        <div className="px-5 pt-4">
          <div className="grid grid-cols-2 gap-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1">
            <button
              type="button"
              onClick={() => switchMode('signin')}
              className={`rounded-lg py-1.5 text-xs font-semibold transition ${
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
              className={`rounded-lg py-1.5 text-xs font-semibold transition ${
                mode === 'signup'
                  ? 'bg-[var(--accent-pill-bg)] text-[var(--accent-pill-fg)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              Sign Up
            </button>
          </div>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2.5 text-xs text-[var(--text-primary)]">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--text-primary)]" />
              <span>{error}</span>
            </div>
          )}

          {notice && (
            <div className="flex items-start gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2.5 text-xs text-[var(--text-primary)]">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--text-primary)]" />
              <span>{notice}</span>
            </div>
          )}

          <div>
            <label
              htmlFor="auth-email"
              className="mb-1.5 block text-xs font-medium text-[var(--text-primary)]"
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
              className="h-10 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 text-base text-[var(--text-primary)] placeholder-[var(--text-muted)] transition outline-none focus:border-[var(--border-strong)] sm:text-sm"
            />
          </div>

          <div>
            <label
              htmlFor="auth-password"
              className="mb-1.5 block text-xs font-medium text-[var(--text-primary)]"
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
                className="h-10 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] pr-10 pl-3.5 text-base text-[var(--text-primary)] placeholder-[var(--text-muted)] transition outline-none focus:border-[var(--border-strong)] sm:text-sm"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-md p-1 text-[var(--text-muted)] transition hover:text-[var(--text-primary)]"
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
            className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent-pill-bg)] text-xs font-semibold tracking-wide text-[var(--accent-pill-fg)] transition hover:opacity-90 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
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

          <p className="text-center text-[11px] text-[var(--text-muted)]">
            Local chats stay saved in your browser when signed out.
          </p>
        </form>
      </div>
    </div>,
    document.body,
  )
}
