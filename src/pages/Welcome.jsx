import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../auth'
import { Logo } from '../ui'

export default function Welcome() {
  const { session, reload } = useAuth()
  const nav = useNavigate()
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const enter = async target => {
    setBusy(true)
    setErr('')
    const { error } = await supabase
      .from('profiles')
      .update({ welcome_seen: true })
      .eq('id', session.user.id)

    if (error) {
      setErr(`Impossible de finaliser l'ouverture de votre espace : ${error.message}`)
      setBusy(false)
      return
    }
    await reload()
    nav(target)
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-navy to-[#091738] text-white grid place-items-center p-5">
      <div className="max-w-2xl text-center">
        <div className="pop mx-auto mb-6 w-32 rounded-3xl bg-white p-2 shadow-2xl">
          <Logo className="h-28 w-full" />
        </div>
        <h1 className="rise text-2xl font-extrabold text-white sm:text-4xl">
          BIENVENUE DANS LA FAMILLE <span className="text-brand">HTIB CONNECT</span> !
        </h1>
        <div className="rise mt-6 space-y-3 rounded-3xl border border-white/10 bg-white/5 p-6 text-left text-sm leading-relaxed text-blue-100 sm:text-base" style={{ animationDelay: '.2s' }}>
          <p>Félicitations et bienvenue dans notre communauté !</p>
          <p>Tu fais désormais partie d'un espace créé pour rapprocher les élèves et étudiants de HTIB ATLANTIS.</p>
          <p>Nous tenons également à exprimer notre reconnaissance au fondateur de cet institut. Grâce à sa vision et à son initiative, nous avons aujourd'hui la chance d'apprendre, de développer nos compétences et de préparer notre avenir.</p>
          <p>En rejoignant cette communauté, tu participes à une nouvelle manière de partager nos connaissances, de nous entraider et de rester connectés.</p>
          <p>Que ton parcours à HTIB soit rempli d'apprentissage, de réussite et de belles rencontres.</p>
          <p className="font-semibold text-white">Bienvenue chez toi !</p>
          <p className="text-right italic text-blue-200">La communauté HTIB CONNECT.</p>
        </div>

        {err && (
          <p className="mt-4 rounded-xl bg-red-500/20 px-4 py-2 text-sm text-red-100">{err}</p>
        )}

        <div className="rise mt-8 flex flex-wrap justify-center gap-3" style={{ animationDelay: '.4s' }}>
          <button
            disabled={busy}
            onClick={() => enter('/app')}
            className="rounded-full bg-white px-8 py-3 text-base font-bold text-navy shadow-lg transition hover:bg-sky disabled:opacity-50"
          >
            Accéder à mon espace
          </button>
          <button
            disabled={busy}
            onClick={() => enter('/groupes')}
            className="rounded-full border border-white/60 px-7 py-3 text-base font-semibold text-white transition hover:bg-white/10 disabled:opacity-50"
          >
            Rejoindre un groupe scolaire
          </button>
        </div>
      </div>
    </div>
  )
}
