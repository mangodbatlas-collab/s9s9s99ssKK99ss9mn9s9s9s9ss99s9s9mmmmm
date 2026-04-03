require('dotenv').config();
const express = require('express');
const axios   = require('axios');

const app  = express();
const PORT = process.env.PORT || 3000;

// ── DevToolBox API — sin key, sin login ────────────────────────
const AI_URL     = 'https://devtoolbox-api.devtoolbox-api.workers.dev/ai/generate';
const AI_TIMEOUT = parseInt(process.env.AI_TIMEOUT) || 20000;

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ── Estado en memoria ──────────────────────────────────────────
let lastUserMessage   = '';
let lastAIResponse    = '';
let lastProcessedText = '';
let isProcessing      = false;

// ── Helper: texto del request GET o POST ──────────────────────
function getText(req) {
  return (req.query.text || req.body?.text || '').trim();
}

// ── Llamar a DevToolBox AI (sin key) ──────────────────────────
async function askAI(userText) {
  const res = await axios.post(
    AI_URL,
    { prompt: userText },
    {
      headers: { 'Content-Type': 'application/json' },
      timeout: AI_TIMEOUT,
    }
  );
  // Extraer texto de la respuesta
  const data = res.data;
  return (
    data.response  ||
    data.result    ||
    data.text      ||
    data.output    ||
    JSON.stringify(data)
  ).trim();
}

// ── POST/GET /send ─────────────────────────────────────────────
app.all('/send', async (req, res) => {
  const text = getText(req);

  // CASO 1: vacío
  if (!text)
    return res.json({ status: 'ignored', reason: 'empty' });

  // CASO 1b: empieza con "/"
  if (text.startsWith('/'))
    return res.json({ status: 'ignored', reason: 'starts with /' });

  // CASO 2: duplicado
  if (text === lastUserMessage)
    return res.json({ status: 'ignored', reason: 'duplicate' });

  // CASO 3: la IA ya respondió recientemente
  if (lastProcessedText.startsWith('/'))
    return res.json({ status: 'ignored', reason: 'AI already responded' });

  // CASO 4: ya hay una llamada en curso
  if (isProcessing)
    return res.json({ status: 'ignored', reason: 'processing' });

  // ✔ Válido → enviar a DevToolBox AI
  lastUserMessage   = text;
  lastProcessedText = text;
  isProcessing      = true;

  // Responder al cliente de inmediato
  res.json({ status: 'sent', text });

  try {
    const aiRaw   = await askAI(text);
    const aiReply = '/' + aiRaw;          // siempre agregar "/"

    lastAIResponse    = aiReply;
    lastProcessedText = aiReply;
    console.log(`[OK] "${text}" → "${aiReply.substring(0, 80)}"`);
  } catch (err) {
    console.error('[ERROR AI]', err.message);
    lastProcessedText = '';               // permitir reintento
  } finally {
    isProcessing = false;
  }
});

// ── GET /last ──────────────────────────────────────────────────
// La app hace polling cada 1 segundo a este endpoint
app.get('/last', (req, res) => {
  res.json({ reply: lastAIResponse });
});

// ── GET /status (debug) ────────────────────────────────────────
app.get('/status', (req, res) => {
  res.json({ lastUserMessage, lastAIResponse, lastProcessedText, isProcessing });
});

app.listen(PORT, () => {
  console.log(`Servidor corriendo en puerto ${PORT}`);
  console.log(`IA: DevToolBox API (sin key) → ${AI_URL}`);
});
