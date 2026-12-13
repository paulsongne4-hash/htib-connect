import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './index.css'
import { supabaseConfigured } from './lib/supabase'

function SetupNotice() {
  return (
    <div className="grid min-h-screen place-items-center bg-sky p-6 text-navy">
      <div className="max-w-lg rounded-3xl border border-slate-200 bg-white p-8 shadow-lg">
        <h1 className="text-2xl font-extrabold">HTIB CONNECT — configuration requise</h1>
        <p className="mt-3 text-sm leading-relaxed text-slate-600">
          Les variables publiques Supabase ne sont pas encore injectées dans ce build :
        </p>
        <pre className="mt-4 overflow-x-auto rounded-xl bg-slate-100 p-3.5 text-xs text-slate-800">
{`VITE_SUPABASE_URL=https://VOTRE-PROJET.supabase.co
VITE_SUPABASE_ANON_KEY=VOTRE_CLE_ANON_PUBLIQUE`}
        </pre>
        <ul className="mt-4 list-disc space-y-1.5 pl-5 text-xs leading-relaxed text-slate-600">
          <li>
            <strong>Sur Vercel :</strong> ouvrez <em>Settings &gt; Environment Variables</em>, ajoutez{' '}
            <code>VITE_SUPABASE_URL</code> et <code>VITE_SUPABASE_ANON_KEY</code> (pour Production &amp; Preview), puis lancez un <strong>Redeploy</strong>.
          </li>
          <li>
            <strong>En local :</strong> renseignez ces variables dans le fichier <code>.env</code> à la racine puis relancez <code>npm run dev</code>.
          </li>
        </ul>
      </div>
    </div>
  )
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>{supabaseConfigured ? <App /> : <SetupNotice />}</React.StrictMode>
)
