import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider, useAuth } from './auth'
import { supabase } from './lib/supabase'
import Home from './pages/Home'
import Auth from './pages/Auth'
import Welcome from './pages/Welcome'
import Dashboard from './pages/Dashboard'
import NewsList from './pages/NewsList'
import NewsDetail from './pages/NewsDetail'

const Loading = () => (
  <div className="grid min-h-screen place-items-center bg-white text-sm font-semibold text-navy dark:bg-slate-950 dark:text-white">
    Chargement de votre espace…
  </div>
)

function Private({ children, welcome = false }) {
  const { status, session, profile, authError, reload } = useAuth()

  if (status === 'loading') return <Loading />
  if (status === 'unauthenticated' || !session) return <Navigate to="/connexion" replace />

  if (status === 'error' || !profile) {
    return (
      <div className="grid min-h-screen place-items-center bg-sky p-6 dark:bg-slate-950 dark:text-white">
        <div className="max-w-md space-y-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
          <h1 className="text-xl font-bold text-navy dark:text-white">Problème de chargement</h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {authError || 'Votre profil utilisateur n’a pas pu être chargé depuis Supabase.'}
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => reload()}
              className="rounded-full bg-navy px-5 py-2 text-sm font-semibold text-white hover:bg-royal"
            >
              Réessayer
            </button>
            <button
              onClick={async () => {
                await supabase.auth.signOut()
                window.location.href = '/connexion'
              }}
              className="rounded-full border border-slate-300 px-5 py-2 text-sm font-semibold dark:border-slate-700"
            >
              Déconnexion
            </button>
          </div>
        </div>
      </div>
    )
  }

  // La page de remerciement n'est montrée qu'une fois : tant que welcome_seen est faux
  if (!welcome && !profile.welcome_seen) return <Navigate to="/bienvenue" replace />
  if (welcome && profile.welcome_seen) return <Navigate to="/app" replace />
  return children
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/actualites" element={<NewsList />} />
          <Route path="/actualites/:id" element={<NewsDetail />} />
          <Route path="/connexion" element={<Auth mode="login" />} />
          <Route path="/inscription" element={<Auth mode="signup" />} />
          <Route path="/bienvenue" element={<Private welcome><Welcome /></Private>} />
          <Route path="/app" element={<Private><Dashboard /></Private>} />
          <Route path="/groupes" element={<Private><Dashboard initialTab="groups" /></Private>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}
