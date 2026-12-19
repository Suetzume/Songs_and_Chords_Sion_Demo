import { parseSongFromUrl } from './_songParser.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { url, targetKey } = req.body || {};
    if (!url) {
      return res.status(400).json({ error: 'Передайте поле url' });
    }
    const song = await parseSongFromUrl(url, targetKey || null);
    return res.status(200).json({ ok: true, song });
  } catch (err) {
    return res.status(422).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Ошибка при разборе ссылки'
    });
  }
}
