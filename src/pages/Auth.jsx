import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../auth'
import { Logo, ThemeToggle } from '../ui'
import { ArrowLeftIcon } from '../components/Icons'

const input = 'w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm outline-none transition focus:border-royal focus:ring-2 focus:ring-royal/15 dark:border-slate-700 dark:bg-slate-900 dark:text-white'

export default function Auth({ mode }) {
  const signup = mode === 'signup'
  const nav = useNavigate()
  const { status, reload } = useAuth()

  useEffect(() => {
    if (status === 'authenticated') nav('/app', { replace: true })
  }, [status, nav])
  const [f, setF] = useState({
    last_name: '',
    first_name: '',
    email: '',
    password: '',
    confirm_password: ''
  })
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const set = k => e => setF({ ...f, [k]: e.target.value })

  const submit = async e => {
    e.preventDefault()
    setErr('')

    const email = f.email.trim()
    const firstName = f.first_name.trim()
    const lastName = f.last_name.trim()

    if (signup) {
      if (!lastName || !firstName) {
        setErr('Veuillez renseigner votre nom et votre prénom.')
        return
      }
      if (f.password !== f.confirm_password) {
        setErr('Les deux mots de passe ne correspondent pas.')
        return
      }
    }

    setBusy(true)
    try {
      if (signup) {
        let serverHandled = false
        try {
          const res = await fetch('/api/signup', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              first_name: firstName,
              last_name: lastName,
              email,
              password: f.password
            })
          })
          const payload = await res.json().catch(() => ({}))
          if (res.ok && payload.ok) {
            serverHandled = true
          } else if (res.status >= 400 && payload.error) {
            setErr(payload.error)
            setBusy(false)
            return
          }
        } catch {
          // Bascule sur supabase.auth.signUp() si l'API serveur est indisponible
        }

        if (serverHandled) {
          const { data: loginData, error: loginErr } = await supabase.auth.signInWithPassword({
            email,
            password: f.password
          })
          if (loginErr) {
            setErr(loginErr.message)
            setBusy(false)
            return
          }
          await reload(loginData.session)
          nav('/app')
          setBusy(false)
          return
        }

        const { data, error } = await supabase.auth.signUp({
          email,
          password: f.password,
          options: {
            data: {
              first_name: firstName,
              last_name: lastName
            }
          }
        })

        if (error) {
          setErr(error.message)
        } else if (data.session) {
          await reload(data.session)
          nav('/app')
        } else {
          const { data: loginData, error: loginErr } = await supabase.auth.signInWithPassword({
            email,
            password: f.password
          })
          if (!loginErr && loginData.session) {
            await reload(loginData.session)
            nav('/app')
          } else {
            setErr(
              'Inscription créée, mais Supabase Auth exige encore une confirmation par e-mail : désactivez « Confirm email » dans Supabase ou renseignez SUPABASE_SERVICE_ROLE_KEY dans .env.'
            )
          }
        }
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({
          email,
          password: f.password
        })
        if (error) {
          setErr('E-mail ou mot de passe incorrect.')
        } else {
          await reload(data.session)
          nav('/app')
        }
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="min-h-screen bg-sky px-4 py-8 dark:bg-slate-950 dark:text-white flex flex-col justify-center">
      <div className="mx-auto w-full max-w-md">
        <div className="mb-4 flex items-center justify-between">
          <Link to="/" className="inline-flex items-center gap-1.5 text-sm font-semibold text-navy hover:underline dark:text-blue-300">
            <ArrowLeftIcon className="h-4 w-4" />
            Retour à l'accueil
          </Link>
          <ThemeToggle />
        </div>

        <form onSubmit={submit} className="space-y-4 rounded-3xl border border-slate-200/80 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900 sm:p-8">
          <div className="flex items-center gap-3">
            <Logo className="h-12 w-12 border border-slate-100 p-0.5" />
            <div>
              <div className="text-sm font-extrabold text-navy dark:text-white">HTIB CONNECT</div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Institut Supérieur HTIB ATLANTIS</div>
            </div>
          </div>

          <h1 className="pt-1 text-2xl font-extrabold text-navy dark:text-white">
            {signup ? 'Créer un compte' : 'Connexion'}
          </h1>
          {signup && (
            <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400 sm:text-sm">
              Inscription rapide sans confirmation par e-mail. Vous pourrez rejoindre votre groupe scolaire dès l'ouverture de votre espace.
            </p>
          )}

          {signup && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input
                required
                name="last_name"
                placeholder="Nom"
                className={input}
                value={f.last_name}
                onChange={set('last_name')}
              />
              <input
                required
                name="first_name"
                placeholder="Prénom"
                className={input}
                value={f.first_name}
                onChange={set('first_name')}
              />
            </div>
          )}

          <input
            required
            type="email"
            name="email"
            placeholder="Adresse e-mail"
            className={input}
            value={f.email}
            onChange={set('email')}
          />

          <input
            required
            type="password"
            name="password"
            minLength={6}
            placeholder="Mot de passe (6 caractères min.)"
            className={input}
            value={f.password}
            onChange={set('password')}
          />

          {signup && (
            <input
              required
              type="password"
              name="confirm_password"
              minLength={6}
              placeholder="Confirmer le mot de passe"
              className={input}
              value={f.confirm_password}
              onChange={set('confirm_password')}
            />
          )}

          {err && (
            <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">
              {err}
            </p>
          )}

          <button
            disabled={busy}
            className="w-full rounded-full bg-navy py-3 text-sm font-bold text-white shadow transition hover:bg-royal disabled:opacity-50"
          >
            {busy ? 'Traitement en cours…' : signup ? 'Créer mon compte' : 'Me connecter'}
          </button>

          <p className="text-center text-sm text-slate-600 dark:text-slate-300">
            {signup ? (
              <>Déjà membre ? <Link className="font-bold text-royal hover:underline dark:text-blue-400" to="/connexion">Connexion</Link></>
            ) : (
              <>Pas encore de compte ? <Link className="font-bold text-royal hover:underline dark:text-blue-400" to="/inscription">Rejoindre</Link></>
            )}
          </p>
        </form>
      </div>
    </div>
  )
}
