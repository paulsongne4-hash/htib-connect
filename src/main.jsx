import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './index.css'
import { supabaseConfigured } from './lib/supabase'

function SetupNotice() {
  return (
    <div className="grid min-h-screen place-items-center bg-white p-6 text-navy">
      <div className="max-w-lg rounded-2xl border border-navy/10 p-8 shadow-sm">
        <h1 className="text-2xl font-bold">HTIB CONNECT — configuration requise</h1>
        <p className="mt-4">
          Le fichier <code>.env</code> est absent ou incomplet. Créez-le à la racine du projet
          à partir de <code>.env.example</code> et renseignez :
        </p>
        <pre className="mt-4 overflow-x-auto rounded-lg bg-slate-100 p-3 text-sm">
{`VITE_SUPABASE_URL=https://VOTRE-PROJET.supabase.co
VITE_SUPABASE_ANON_KEY=VOTRE_CLE_ANON_PUBLIQUE`}
        </pre>
        <p className="mt-4 text-sm text-slate-600">
          Puis redémarrez le serveur (<code>npm run dev</code>).
        </p>
      </div>
    </div>
  )
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>{supabaseConfigured ? <App /> : <SetupNotice />}</React.StrictMode>
)
