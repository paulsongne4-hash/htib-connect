import { handleCleanupMessagesRequest } from '../server/cleanupApi.mjs'

export default async function handler(req, res) {
  if (req.method !== 'POST' && req.method !== 'GET') {
    return res.status(405).json({ error: 'Méthode non autorisée.' })
  }
  const result = await handleCleanupMessagesRequest(req.headers, process.env)
  return res.status(result.status).json(result.body)
}
