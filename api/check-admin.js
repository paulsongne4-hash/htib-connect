import { handleCheckAdminRequest } from '../server/authApi.mjs'

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Méthode non autorisée.' })
  }
  const result = await handleCheckAdminRequest(req.headers.authorization, process.env)
  return res.status(result.status).json(result.body)
}
