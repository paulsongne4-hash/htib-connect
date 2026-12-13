import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../auth'
import { Logo, ThemeToggle } from '../ui'
import { CloseIcon, MenuIcon } from './Icons'

const NAV_LINKS = [
  { label: 'Accueil', to: '/' },
  { label: 'Présentation', to: '/#presentation' },
  { label: 'Formations', to: '/#formations' },
  { label: 'Actualités', to: '/actualites' },
  { label: 'Communauté', to: '/#communaute' },
  { label: 'Hommage', to: '/#hommage' }
]

export function PublicNavbar() {
  const { session } = useAuth()
  const [open, setOpen] = useState(false)
  const { pathname } = useLocation()

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-950/95">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <Link to="/" className="flex items-center gap-3 min-w-0">
          <Logo className="h-11 w-11 shrink-0 border border-slate-200 bg-white p-0.5 shadow-sm" />
          <div className="min-w-0">
            <div className="truncate text-sm font-extrabold tracking-tight text-navy dark:text-white sm:text-base">
              HTIB CONNECT
            </div>
            <div className="truncate text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Institut Supérieur HTIB ATLANTIS
            </div>
          </div>
        </Link>

        <nav className="hidden items-center gap-6 text-sm font-medium text-slate-700 dark:text-slate-200 lg:flex">
          {NAV_LINKS.map(item =>
            item.to.startsWith('/#') ? (
              <a
                key={item.label}
                href={item.to}
                className="transition hover:text-royal dark:hover:text-white"
              >
                {item.label}
              </a>
            ) : (
              <Link
                key={item.label}
                to={item.to}
                className={`transition hover:text-royal dark:hover:text-white ${
                  pathname === item.to ? 'font-bold text-royal dark:text-white' : ''
                }`}
              >
                {item.label}
              </Link>
            )
          )}
        </nav>

        <div className="flex items-center gap-2">
          <ThemeToggle className="text-slate-700 dark:text-slate-200" />
          {!session && (
            <Link
              to="/connexion"
              className="hidden rounded-full border border-navy/25 px-4 py-2 text-sm font-semibold text-navy transition hover:bg-sky dark:border-slate-700 dark:text-white dark:hover:bg-slate-800 sm:inline-flex"
            >
              Connexion
            </Link>
          )}
          <Link
            to={session ? '/app' : '/inscription'}
            className="hidden rounded-full bg-navy px-5 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-royal sm:inline-flex"
          >
            {session ? 'Mon espace' : 'Rejoindre'}
          </Link>
          <button
            type="button"
            onClick={() => setOpen(!open)}
            aria-label={open ? 'Fermer le menu' : 'Ouvrir le menu'}
            className="inline-flex items-center justify-center rounded-xl border border-slate-200 p-2 text-navy dark:border-slate-700 dark:text-white lg:hidden"
          >
            {open ? <CloseIcon className="h-5 w-5" /> : <MenuIcon className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {open && (
        <div className="border-t border-slate-200 bg-white px-4 py-4 dark:border-slate-800 dark:bg-slate-950 lg:hidden">
          <nav className="flex flex-col gap-2 text-sm font-medium">
            {NAV_LINKS.map(item =>
              item.to.startsWith('/#') ? (
                <a
                  key={item.label}
                  href={item.to}
                  onClick={() => setOpen(false)}
                  className="rounded-xl px-3 py-2.5 text-slate-700 hover:bg-sky dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  {item.label}
                </a>
              ) : (
                <Link
                  key={item.label}
                  to={item.to}
                  onClick={() => setOpen(false)}
                  className="rounded-xl px-3 py-2.5 text-slate-700 hover:bg-sky dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  {item.label}
                </Link>
              )
            )}
          </nav>
          <div className="mt-4 flex flex-col gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
            {!session && (
              <Link
                to="/connexion"
                onClick={() => setOpen(false)}
                className="w-full rounded-full border border-navy/30 py-2.5 text-center text-sm font-semibold text-navy dark:border-slate-700 dark:text-white"
              >
                Connexion
              </Link>
            )}
            <Link
              to={session ? '/app' : '/inscription'}
              onClick={() => setOpen(false)}
              className="w-full rounded-full bg-navy py-2.5 text-center text-sm font-semibold text-white"
            >
              {session ? 'Accéder à mon espace' : 'Créer un compte'}
            </Link>
          </div>
        </div>
      )}
    </header>
  )
}

export function PublicFooter() {
  return (
    <footer className="bg-navy text-white">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 sm:px-6 md:grid-cols-3">
        <div>
          <div className="flex items-center gap-3">
            <Logo className="h-12 w-12 bg-white p-1" />
            <div>
              <div className="font-extrabold tracking-tight">HTIB CONNECT</div>
              <div className="text-xs text-blue-200">Institut Supérieur HTIB ATLANTIS</div>
            </div>
          </div>
          <p className="mt-4 text-sm leading-relaxed text-blue-100/80">
            Un établissement, plusieurs parcours, une seule communauté. Adétikopé, Togo — Rassembler, connecter et valoriser toute la communauté éducative.
          </p>
        </div>

        <div>
          <h3 className="text-sm font-bold uppercase tracking-wider text-blue-200">Navigation</h3>
          <ul className="mt-3 space-y-2 text-sm text-blue-100/85">
            <li><Link to="/" className="hover:text-white">Accueil</Link></li>
            <li><Link to="/actualites" className="hover:text-white">Actualités officielles</Link></li>
            <li><a href="/#formations" className="hover:text-white">Formations & Niveaux</a></li>
            <li><a href="/#hommage" className="hover:text-white">Hommage au fondateur</a></li>
          </ul>
        </div>

        <div>
          <h3 className="text-sm font-bold uppercase tracking-wider text-blue-200">Espace membre</h3>
          <ul className="mt-3 space-y-2 text-sm text-blue-100/85">
            <li><Link to="/inscription" className="hover:text-white">Rejoindre la communauté</Link></li>
            <li><Link to="/connexion" className="hover:text-white">Se connecter</Link></li>
            <li><Link to="/app" className="hover:text-white">Mon espace personnel</Link></li>
            <li><Link to="/groupes" className="hover:text-white">Groupes scolaires</Link></li>
          </ul>
        </div>
      </div>

      <div className="border-t border-white/10 px-4 py-4 text-center text-xs text-blue-200/80">
        © {new Date().getFullYear()} HTIB CONNECT · Institut Supérieur HTIB ATLANTIS — Adétikopé, Togo.
      </div>
    </footer>
  )
}
