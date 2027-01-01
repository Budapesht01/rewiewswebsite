require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const fetch = require('node-fetch');
const path = require('path');
const http = require('http');
const { WebSocketServer, WebSocket } = require('ws');

const app = express();
const server = http.createServer(app);
const {createCatalog,installCatalog,bookId:externalBook,musicId:externalMusic}=require('./discovery-catalog.cjs');
const discovery=createCatalog();
const {installBookEditions}=require('./book-editions.cjs');
const {installVinylCollection,privateVinylField,musicTitles}=require('./vinyl-collection.cjs');
const { installBookshelf, bookTitles } = require('./bookshelf.cjs');
const { archiveSeal, reviewView, signedBody, normalizeReview } = require('./museum-signing.cjs');
const wss = new WebSocketServer({ server, maxPayload: 16 * 1024 });
app.disable('x-powered-by');
app.use((req, res, next) => {
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  const localDeckPage = /^\/(?:music|vinyl-collection)(?:\.html)?\/?$/i.test(req.path);
  res.set('Content-Security-Policy', "base-uri 'self'; object-src 'none'" + (localDeckPage ? "; media-src blob:" : ""));
  const containsSignatures = req.path.startsWith('/api/reviews/') ||
    (req.path.startsWith('/api/games/') && req.path.endsWith('/reviews'));
  const isShelf = ['/api/bookshelf','/api/vinyl-collection'].some(base => req.path === base || req.path.startsWith(base+'/'));
  if (isShelf) res.vary('Authorization');
  if (isShelf || containsSignatures || req.path.startsWith('/api/auth/') || req.path.startsWith('/api/profile/') || req.headers.authorization) {
    res.set('Cache-Control', 'private, no-store');
  }
  next();
});

// Only browser-facing files are mounted; the deployment directory also contains server code.
const publicDir = require('fs').existsSync(path.join(__dirname, 'public'))
  ? path.join(__dirname, 'public')
  : __dirname;
const pages = ['personal', 'index', 'archive', 'cinema', 'game', 'cultural-wing', 'music',
  'literature', 'bookshelf', 'vinyl-collection', 'personal-wing', 'collector-wing', 'research-wing', 'digital-ark'];
const rootAssets = ['literature-catalog.js', 'literature-catalog.css', 'music-discovery.js', 'music-discovery.css', 'responsive.css', 'museum-rooms.css', 'museum-scale.css', 'cinema-language.css', 'museum-threshold.css', 'museum-threshold.js', 'literature-dossier.css', 'literature-ratings.js', 'museum-entry.js', 'museum-media-link.js', 'literature-titles.js', 'music-itunes-store-badge.png',
  'museum-seal-folio.svg', 'museum-seal-orbit.svg', 'museum-seal-index.svg',
  ...['music', 'literature', 'bookshelf', 'vinyl-collection', 'personal-wing', 'collector-wing', 'research-wing', 'digital-ark'].flatMap(base => [base + '.css', base + '.js'])];
const publicFiles = [...pages.map(base => base + '.html'), ...rootAssets,
  ...['background.js', 'content.js', 'manifest.json', 'popup.html', 'popup.js'].map(name => 'extension/' + name)];
for (const name of publicFiles) app.get('/' + name, (req, res) => res.sendFile(path.join(publicDir, name)));
app.use('/museum-assets', express.static(path.join(publicDir, 'museum-assets'), {
  dotfiles: 'deny', index: false, redirect: false,
}));

// ─── DB CONNECTION ────────────────────────────────────────────────────────────
mongoose.connect(process.env.MONGODB_URI)
  .then(() => console.log('MongoDB connected'))
  .catch(() => console.error('MongoDB connection unavailable'));

// ─── SCHEMAS ──────────────────────────────────────────────────────────────────

const criterionSchema = new mongoose.Schema({
  name: String,
  score: { type: Number, min: 0, max: 10 },
  multiplier: Number
});

const reviewSchema = new mongoose.Schema({
  userId:    { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  username:  String,
  tmdbId:    Number,
  exhibitId: String,
  // Stable display even if an external record is removed or a provider is offline.
  exhibitTitleSnapshot: {type:String,maxlength:160},
  mediaType: { type: String, enum: ['movie', 'tv', 'game', 'music', 'book'] },
  criteria:  [criterionSchema],
  totalScore: Number,
  comment:   String,
  signatureData: { type: String, default: null },
  createdAt: { type: Date, default: Date.now }
});

// Legacy film/TV/game documents have no exhibitId and are outside this index.
reviewSchema.index({ mediaType: 1, exhibitId: 1, userId: 1 }, {
  unique: true,
  partialFilterExpression: { exhibitId: { $type: 'string' } },
});

const userSchema = new mongoose.Schema({
  vinylCollection: privateVinylField(mongoose),
  username:      { type: String, unique: true, trim: true },
  email:         { type: String, unique: true, lowercase: true },
  password:      String,
  avatar:        { type: Number, default: 0 },
  signatureData: { type: String, default: null },
  createdAt:     { type: Date, default: Date.now }
});

const User   = mongoose.model('User', userSchema);
const Review = mongoose.model('Review', reviewSchema);

// ─── ROOM SCHEMA ──────────────────────────────────────────────────────────────
const roomSchema = new mongoose.Schema({
  code:      { type: String, unique: true },        // 6-char invite code
  hostId:    { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  hostName:  String,
  title:     { type: String, default: '' },         // optional label
  createdAt: { type: Date, default: Date.now, expires: 86400 } // TTL 24h
});
const Room = mongoose.model('Room', roomSchema);

// ─── ROOM HELPERS ─────────────────────────────────────────────────────────────
function genCode() {
  return Math.random().toString(36).slice(2, 8).toUpperCase();
}

// In-memory state per room:
// rooms[code] = { clients: Map<ws, { username, isHost }>, state: { paused, time, updatedAt } }
const rooms = Object.create(null);

function getRoom(code) {
  if (!rooms[code]) rooms[code] = { clients: new Map(), state: { paused: true, time: 0, updatedAt: Date.now() } };
  return rooms[code];
}

function broadcast(code, payload, excludeWs = null) {
  const room = rooms[code];
  if (!room) return;
  const msg = JSON.stringify(payload);
  room.clients.forEach((info, ws) => {
    if (ws !== excludeWs && ws.readyState === WebSocket.OPEN) {
      ws.send(msg);
    }
  });
}

function broadcastMembers(code) {
  const room = rooms[code];
  if (!room) return;
  const members = [...room.clients.values()].map(c => c.username);
  room.clients.forEach((info, ws) => {
    if (ws.readyState === WebSocket.OPEN)
      ws.send(JSON.stringify({ type: 'members', members }));
  });
}

// ─── WEBSOCKET ────────────────────────────────────────────────────────────────
wss.on('connection', (ws) => {
  let currentCode = null;
  let currentUser = null;

  ws.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }
    if (!msg || typeof msg !== 'object') return;

    // ── JOIN ──────────────────────────────────────────────────────────────────
    if (msg.type === 'join') {
      const { code, username } = msg;
      if (typeof code !== 'string' || !/^[A-Z0-9]{6}$/i.test(code) || typeof username !== 'string' || !username || username.length > 64) return;
      currentCode = code.toUpperCase();
      currentUser = username;

      const room = getRoom(currentCode);
      const isHost = room.clients.size === 0;
      room.clients.set(ws, { username, isHost });

      ws.send(JSON.stringify({ type: 'sync', state: room.state, isHost }));
      broadcastMembers(currentCode);
      return;
    }

    if (!currentCode) return;
    const room = rooms[currentCode];
    if (!room) return;
    const me = room.clients.get(ws);
    if (!me) return;

    // ── PLAY / PAUSE ──────────────────────────────────────────────────────────
    if (msg.type === 'play' || msg.type === 'pause') {
      room.state.paused    = msg.type === 'pause';
      room.state.time      = msg.time ?? room.state.time;
      room.state.updatedAt = Date.now();
      broadcast(currentCode, { type: msg.type, time: room.state.time, from: currentUser }, ws);
      return;
    }

    // ── SEEK ──────────────────────────────────────────────────────────────────
    if (msg.type === 'seek') {
      room.state.time      = msg.time;
      room.state.updatedAt = Date.now();
      broadcast(currentCode, { type: 'seek', time: msg.time, from: currentUser }, ws);
      return;
    }

    // ── PING (drift correction) ───────────────────────────────────────────────
    if (msg.type === 'ping') {
      if (me.isHost) {
        room.state.time      = msg.time;
        room.state.updatedAt = Date.now();
      }
      ws.send(JSON.stringify({ type: 'pong', serverTime: Date.now(), state: room.state }));
      return;
    }

    // ── CHAT ──────────────────────────────────────────────────────────────────
    if (msg.type === 'chat') {
      const text = String(msg.text || '').slice(0, 300);
      if (!text) return;
      broadcast(currentCode, { type: 'chat', from: currentUser, text }, null);
      return;
    }
  });

  ws.on('close', () => {
    if (!currentCode || !rooms[currentCode]) return;
    rooms[currentCode].clients.delete(ws);
    if (rooms[currentCode].clients.size === 0) {
      delete rooms[currentCode];
    } else {
      broadcastMembers(currentCode);
    }
  });
});

// ─── SCORING CRITERIA ─────────────────────────────────────────────────────────

const CRITERIA = {
  movie: [
    { name: 'Сценарий, Главный сюжет и Логика',                  multiplier: 1.3 },
    { name: 'Развитие персонажей и Актёрская игра',              multiplier: 1.3 },
    { name: 'Атмосфера, Вайб и Мироустройство',                  multiplier: 1.2 },
    { name: 'Масштаб съёмок и Постановка (Production Value)',    multiplier: 1.1 },
    { name: 'Режиссура, Операторская работа и Монтаж',           multiplier: 1.1 },
    { name: 'Саундтрек и Звук',                                  multiplier: 1.0 },
    { name: 'Темп, Плотность и Зрительский захват',              multiplier: 1.0 },
    { name: 'Кастинг и Второстепенные линии',                    multiplier: 1.0 },
    { name: 'Цельность и Качество финала',                       multiplier: 1.0 },
    { name: 'Культурный феномен и Влияние',                      multiplier: 1.0 },
    { name: 'Общее впечатление',                                 multiplier: 0, independent: true }
  ],
  tv: [
    { name: 'Сценарий, Главный сюжет и Логика',                  multiplier: 1.3 },
    { name: 'Развитие персонажей и Актёрская игра',              multiplier: 1.3 },
    { name: 'Атмосфера, Вайб и Мироустройство / Концепт',        multiplier: 1.2 },
    { name: 'Масштаб съёмок и Постановка (Production Value)',    multiplier: 1.1 },
    { name: 'Режиссура, Операторская работа и Монтаж',           multiplier: 1.1 },
    { name: 'Саундтрек и Звук',                                  multiplier: 1.0 },
    { name: 'Темп, Плотность и Бинж-фактор',                     multiplier: 1.0 },
    { name: 'Кастинг и Второстепенные линии',                    multiplier: 1.0 },
    { name: 'Цельность сезонов и Качество финала',               multiplier: 1.0 },
    { name: 'Культурный феномен и Влияние',                      multiplier: 1.0 },
    { name: 'Общее впечатление',                                 multiplier: 0, independent: true }
  ],
  game: [
    { name: 'Геймплей, Механики и Боевая система',               multiplier: 1.3 },
    { name: 'Сюжет, Нарратив и Сценарная структура',             multiplier: 1.3 },
    { name: 'Техническое исполнение и Визуальные детали',        multiplier: 1.1 },
    { name: 'Левелдизайн и Мироустройство / Лор',                multiplier: 1.2 },
    { name: 'Режиссура, Подача и Постановка кат-сцен',           multiplier: 1.1 },
    { name: 'Саундтрек и Звуковой дизайн',                       multiplier: 1.0 },
    { name: 'Арт-дизайн и Стилистика',                           multiplier: 1.0 },
    { name: 'Игровой темп и Плотность контента',                 multiplier: 1.0 },
    { name: 'Цельность проекта и Качество финала',               multiplier: 1.0 },
    { name: 'Влияние на индустрию и Наследие',                   multiplier: 1.0 },
    { name: 'Общее впечатление',                                 multiplier: 0, independent: true }
  ],
  // New writes use the full rubric; historical documents retain their stored rows, weights and total.
  music: [
    { key: 'composition', name: 'Композиция и мелодика', multiplier: 1.3 },
    { key: 'craft', name: 'Исполнение', multiplier: 1.3 },
    { key: 'sound', name: 'Звук', multiplier: 1.2 },
    { key: 'arrangement', name: 'Аранжировка', multiplier: 1.1 },
    { key: 'rhythm', name: 'Ритм и динамика', multiplier: 1.1 },
    { key: 'timbre', name: 'Тембры и фактура', multiplier: 1.0 },
    { key: 'atmosphere', name: 'Атмосфера', multiplier: 1.0 },
    { key: 'character', name: 'Авторский почерк', multiplier: 1.0 },
    { key: 'echo', name: 'Цельность альбома', multiplier: 1.0 },
    { key: 'resonance', name: 'Эмоциональный отклик', multiplier: 1.0 },
    { key: 'impression', name: 'Общее впечатление', multiplier: 0, independent: true }
  ],
  book: [
    { key: 'language', name: 'Язык', multiplier: 1.3 },
    { key: 'structure', name: 'Композиция', multiplier: 1.3 },
    { key: 'depth', name: 'Глубина идей', multiplier: 1.2 },
    { key: 'voice', name: 'Авторский голос', multiplier: 1.1 },
    { key: 'development', name: 'Развитие замысла', multiplier: 1.1 },
    { key: 'detail', name: 'Точность деталей', multiplier: 1.0 },
    { key: 'rhythm', name: 'Ритм повествования', multiplier: 1.0 },
    { key: 'atmosphere', name: 'Атмосфера', multiplier: 1.0 },
    { key: 'originality', name: 'Самобытность', multiplier: 1.0 },
    { key: 'impact', name: 'Послевкусие', multiplier: 1.0 },
    { key: 'impression', name: 'Общее впечатление', multiplier: 0, independent: true }
  ]
};

// Fixed public IDs from the published catalogues, never from a browser-only shelf.
const EXHIBITS = {
  music: musicTitles,
  book: bookTitles
};
const isExhibitType = type => type === 'music' || type === 'book';
// Explain the change to clients that still have yesterday’s three-slider form open.
const staleExhibitForm = (type, criteria) => isExhibitType(type) && Array.isArray(criteria) && criteria.length === 3;
const refreshRatingMessage = 'Формуляр обновлён. Обновите страницу: теперь в нём 10 критериев и отдельное общее впечатление.';
const validExhibitSteps = criteria => criteria.every(({ score }) => Number.isInteger(score * 2));
const exhibitTitle = (type, id) => isExhibitType(type) ? EXHIBITS[type].get(id) : undefined;
const legacyProfileType = type => type === 'game' ? 'game'
  : { $in: type === 'cinema' ? ['movie', 'tv'] : ['movie', 'tv', 'game'] };

function exhibitReviewView(review, viewerId) {
  return {
    _id: review._id,
    username: review.username,
    mediaType: review.mediaType,
    exhibitId: review.exhibitId,
    title: exhibitTitle(review.mediaType, review.exhibitId) || review.exhibitTitleSnapshot,
    criteria: review.criteria.map(({ name, multiplier, score }) => ({ name, multiplier, score })),
    totalScore: review.totalScore,
    comment: review.comment,
    signatureData: archiveSeal(review.userId),
    createdAt: review.createdAt,
    isOwn: Boolean(viewerId && review.userId && String(review.userId) === String(viewerId))
  };
}

function viewerFromBearer(req) {
  const match = /^Bearer ([^\s]+)$/i.exec(req.get('Authorization') || '');
  if (!match) return null;
  try {
    const { id } = jwt.verify(match[1], process.env.JWT_SECRET);
    return typeof id === 'string' && /^[a-f0-9]{24}$/i.test(id) ? id : null;
  } catch {
    return null;
  }
}

function calcTotal(criteria) {
  // sum of (score * multiplier) / sum of multipliers * 10 → scaled to 110 max
  const raw = criteria.reduce((s, c) => s + c.score * c.multiplier, 0);
  const maxRaw = criteria.reduce((s, c) => s + 10 * c.multiplier, 0);
  return parseFloat(((raw / maxRaw) * 110).toFixed(2));
}

// ─── AUTH MIDDLEWARE ──────────────────────────────────────────────────────────

function auth(req, res, next) {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'No token' });
  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ error: 'Invalid token' });
  }
}

require('./memoria-api.cjs')(app,{express,mongoose,auth,User,publicDir});
app.use(express.json({ limit: '100kb' }));
installCatalog(app,discovery);
installBookshelf(app, { mongoose, auth, User, Review, discovery });
installBookEditions(app);
installVinylCollection(app,{auth,User,Review,discovery});

// ─── AUTH ROUTES ──────────────────────────────────────────────────────────────

app.post('/api/auth/register', async (req, res) => {
  try {
    const { username: rawName, email: rawEmail, password } = req.body || {};
    const username = typeof rawName === 'string' ? rawName.trim() : '';
    const email = typeof rawEmail === 'string' ? rawEmail.trim().toLowerCase() : '';
    if (!username || username.length > 32 || /[\u0000-\u001f\u007f]/u.test(username))
      return res.status(400).json({ error: 'Имя наблюдателя: от 1 до 32 символов' });
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(email))
      return res.status(400).json({ error: 'Укажите корректную почту' });
    if (typeof password !== 'string' || password.length < 6 || Buffer.byteLength(password, 'utf8') > 72)
      return res.status(400).json({ error: 'Пароль: минимум 6 символов, максимум 72 байта' });
    if (!signedBody(req.body))
      return res.status(400).json({ error: 'Подтвердите договор архивной печатью. Обновите страницу, если видите поле для рисунка.' });
    if (await User.exists({ $or: [{ email }, { username }] }))
      return res.status(400).json({ error: 'Пользователь уже существует' });
    const hash = await bcrypt.hash(password, 12);
    const _id = new mongoose.Types.ObjectId();
    const user = await User.create({ _id, username, email, password: hash, signatureData: archiveSeal(_id) });
    const token = jwt.sign({ id: user._id, username: user.username }, process.env.JWT_SECRET, { expiresIn: '30d' });
    res.json({ token, user: { id: user._id, username: user.username, avatar: user.avatar } });
  } catch (e) {
    if (e.code === 11000) return res.status(400).json({ error: 'Пользователь уже существует' });
    res.status(500).json({ error: 'Регистрация сейчас недоступна' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (typeof email !== 'string' || typeof password !== 'string')
      return res.status(400).json({ error: 'Неверный email или пароль' });
    const user = await User.findOne({ email: email.trim().toLowerCase() });
    if (!user || !(await bcrypt.compare(password, user.password)))
      return res.status(400).json({ error: 'Неверный email или пароль' });

    const token = jwt.sign({ id: user._id, username: user.username }, process.env.JWT_SECRET, { expiresIn: '30d' });
    res.json({ token, user: { id: user._id, username: user.username, avatar: user.avatar } });
  } catch (e) {
    res.status(500).json({ error: 'Сервис временно недоступен. Попробуйте позже.' });
  }
});

app.get('/api/auth/me', auth, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('-password -signatureData');
    res.json(user ? { ...user.toObject(), signatureData: archiveSeal(user._id) } : null);
  } catch {
    res.status(500).json({ error: 'Не удалось прочитать профиль' });
  }
});

// Account-only compatibility endpoint; historical drawings are never transmitted.
app.get('/api/auth/signature', auth, (req, res) => {
  res.json({ signatureData: archiveSeal(req.user.id) });
});

// ─── TMDB PROXY ───────────────────────────────────────────────────────────────

const TMDB_BASE = 'https://api.themoviedb.org/3';
const TMDB_HEADERS = {
  Authorization: `Bearer ${process.env.TMDB_TOKEN}`,
  'Content-Type': 'application/json'
};

async function tmdb(path) {
  const sep = path.includes('?') ? '&' : '?';
  const url = `${TMDB_BASE}${path}${sep}language=ru-RU`;
  const r = await fetch(url, { headers: TMDB_HEADERS });
  return r.json();
}

// TMDB fetch without language override (needed for external_ids)
async function tmdbRaw(path) {
  const url = `${TMDB_BASE}${path}`;
  const r = await fetch(url, { headers: TMDB_HEADERS });
  return r.json();
}

// Trending / popular
app.get('/api/media/trending', async (req, res) => {
  try {
    const [movies, tv] = await Promise.all([
      tmdb('/trending/movie/week'),
      tmdb('/trending/tv/week')
    ]);
    res.json({
      movies: movies.results?.slice(0, 12) || [],
      tv:     tv.results?.slice(0, 12) || []
    });
  } catch (e) {
    res.status(500).json({ error: 'Сервис временно недоступен. Попробуйте позже.' });
  }
});

// Genre sections for home page
// genre IDs: 28=Action, 27=Horror, 35=Comedy, 18=Drama, 53=Thriller, 878=Sci-Fi, 16=Animation, 80=Crime
app.get('/api/media/genres/:type', async (req, res) => {
  try {
    const { type } = req.params;
    const endpoint = type === 'tv' ? 'tv' : 'movie';

    const [newReleases, action, horror, drama, thriller, scifi, comedy, crime, animation] = await Promise.all([
      tmdb(`/discover/${endpoint}?sort_by=release_date.desc&vote_count.gte=100`),
      tmdb(`/discover/${endpoint}?with_genres=28&sort_by=popularity.desc`),
      tmdb(`/discover/${endpoint}?with_genres=27&sort_by=popularity.desc`),
      tmdb(`/discover/${endpoint}?with_genres=18&sort_by=popularity.desc`),
      tmdb(`/discover/${endpoint}?with_genres=53&sort_by=popularity.desc`),
      tmdb(`/discover/${endpoint}?with_genres=878&sort_by=popularity.desc`),
      tmdb(`/discover/${endpoint}?with_genres=35&sort_by=popularity.desc`),
      tmdb(`/discover/${endpoint}?with_genres=80&sort_by=popularity.desc`),
      tmdb(`/discover/${endpoint}?with_genres=16&sort_by=popularity.desc`)
    ]);

    res.json({
      newReleases: newReleases.results?.slice(0, 20) || [],
      action:      action.results?.slice(0, 20) || [],
      horror:      horror.results?.slice(0, 20) || [],
      drama:       drama.results?.slice(0, 20) || [],
      thriller:    thriller.results?.slice(0, 20) || [],
      scifi:       scifi.results?.slice(0, 20) || [],
      comedy:      comedy.results?.slice(0, 20) || [],
      crime:       crime.results?.slice(0, 20) || [],
      animation:   animation.results?.slice(0, 20) || []
    });
  } catch (e) {
    res.status(500).json({ error: 'Сервис временно недоступен. Попробуйте позже.' });
  }
});

// Catalogue page — discover with filters
app.get('/api/media/catalogue/:type', async (req, res) => {
  try {
    const { type } = req.params;
    const endpoint = type === 'tv' ? 'tv' : 'movie';
    const { genre, year_from, year_to, sort = 'popularity.desc', page = 1 } = req.query;

    let qs = `sort_by=${sort}&page=${page}&vote_count.gte=50`;
    if (genre) qs += `&with_genres=${genre}`;
    if (year_from) qs += `&${endpoint === 'tv' ? 'first_air_date' : 'release_date'}.gte=${year_from}-01-01`;
    if (year_to)   qs += `&${endpoint === 'tv' ? 'first_air_date' : 'release_date'}.lte=${year_to}-12-31`;

    const data = await tmdb(`/discover/${endpoint}?${qs}`);
    res.json({ results: data.results || [], total_pages: data.total_pages || 1, page: data.page || 1 });
  } catch (e) {
    res.status(500).json({ error: 'Сервис временно недоступен. Попробуйте позже.' });
  }
});

// IMDb rating via TMDB external IDs + OMDB
app.get('/api/media/imdb/:type/:id', async (req, res) => {
  try {
    const { type, id } = req.params;

    // Use tmdbRaw — external_ids doesn't need/support language param
    const extIds = await tmdbRaw(`/${type}/${id}/external_ids`);
    const imdbId = extIds.imdb_id;


    if (!imdbId) return res.json({ imdbRating: null, reason: 'no_imdb_id' });
    if (!process.env.OMDB_KEY) return res.json({ imdbRating: null, reason: 'no_omdb_key' });

    const omdbUrl = `https://www.omdbapi.com/?i=${imdbId}&apikey=${process.env.OMDB_KEY}`;
    const r = await fetch(omdbUrl);
    const d = await r.json();


    const rating = d.imdbRating && d.imdbRating !== 'N/A' ? parseFloat(d.imdbRating) : null;
    res.json({ imdbRating: rating, imdbId });
  } catch (e) {
    res.json({ imdbRating: null, error: 'Оценка IMDb временно недоступна' });
  }
});

// Batch scores — GET /api/media/scores?ids=1,2,3&type=tv
// Per-criterion averages for two-title comparison (VU meters)
app.get('/api/media/:type/:id/criteria-avg', async (req, res) => {
  try {
    const { type, id } = req.params;
    if (type !== 'movie' && type !== 'tv' && type !== 'game')
      return res.status(400).json({ error: 'Invalid type' });

    const reviews = await Review.find({ tmdbId: Number(id), mediaType: type });
    const criteriaList = CRITERIA[type] || [];
    const criteria = criteriaList.map((c, i) => {
      const scores = reviews.map(r => r.criteria[i]?.score).filter(v => typeof v === 'number');
      const avg = scores.length
        ? parseFloat((scores.reduce((s, v) => s + v, 0) / scores.length).toFixed(2))
        : null;
      return { name: c.name, multiplier: c.multiplier, independent: !!c.independent, avg };
    });
    const avgTotal = reviews.length
      ? parseFloat((reviews.reduce((s, r) => s + r.totalScore, 0) / reviews.length).toFixed(2))
      : null;

    res.json({ criteria, avgTotal, count: reviews.length });
  } catch (e) {
    res.status(500).json({ error: 'Сервис временно недоступен. Попробуйте позже.' });
  }
});

app.get('/api/media/scores', async (req, res) => {
  try {
    const ids = (req.query.ids || '').split(',').map(Number).filter(Boolean);
    const type = req.query.type || 'tv';
    if (!ids.length) return res.json({});
    const reviews = await Review.find({ tmdbId: { $in: ids }, mediaType: type });
    const map = {};
    ids.forEach(id => {
      const rr = reviews.filter(r => r.tmdbId === id);
      if (rr.length) {
        map[id] = parseFloat((rr.reduce((s,r) => s + r.totalScore, 0) / rr.length).toFixed(2));
      }
    });
    res.json(map);
  } catch (e) {
    res.status(500).json({ error: 'Сервис временно недоступен. Попробуйте позже.' });
  }
});

// Search
app.get('/api/media/search', async (req, res) => {
  try {
    const { q } = req.query;
    if (!q) return res.json([]);
    const data = await tmdb(`/search/multi?query=${encodeURIComponent(q)}`);
    const results = (data.results || [])
      .filter(r => r.media_type === 'movie' || r.media_type === 'tv')
      .slice(0, 12);
    res.json(results);
  } catch (e) {
    res.status(500).json({ error: 'Сервис временно недоступен. Попробуйте позже.' });
  }
});

// Detail
app.get('/api/media/:type/:id', async (req, res) => {
  try {
    const { type, id } = req.params;
    if (type !== 'movie' && type !== 'tv')
      return res.status(400).json({ error: 'Invalid type' });

    const [detail, credits] = await Promise.all([
      tmdb(`/${type}/${id}`),
      tmdb(`/${type}/${id}/credits`)
    ]);

    // aggregate our scores
    const reviews = await Review.find({ tmdbId: Number(id), mediaType: type });
    const avgScore = reviews.length
      ? parseFloat((reviews.reduce((s, r) => s + r.totalScore, 0) / reviews.length).toFixed(2))
      : null;

    res.json({ ...detail, credits, ourScore: avgScore, reviewCount: reviews.length });
  } catch (e) {
    res.status(500).json({ error: 'Сервис временно недоступен. Попробуйте позже.' });
  }
});

// Stats for hero
app.get('/api/stats', async (req, res) => {
  try {
    const [reviews, users] = await Promise.all([
      Review.countDocuments(),
      User.countDocuments()
    ]);
    res.json({ reviews, users });
  } catch(e) {
    res.json({ reviews: 0, users: 0 });
  }
});

// ─── CRITERIA ROUTE ───────────────────────────────────────────────────────────

app.get('/api/criteria/:type', (req, res) => {
  const { type } = req.params;
  const c = Object.hasOwn(CRITERIA, type) ? CRITERIA[type] : CRITERIA.movie;
  res.json(c);
});

// ─── REVIEWS ──────────────────────────────────────────────────────────────────

app.post('/api/reviews', auth, async (req, res) => {
  const isExhibit = isExhibitType(req.body?.mediaType);
  try {
    if (!signedBody(req.body)) return res.status(400).json({ error: 'Заверьте запись архивной печатью' });
    const { mediaType, exhibitId } = req.body;
    const tmdbId = typeof req.body.tmdbId === 'number' || typeof req.body.tmdbId === 'string' ? Number(req.body.tmdbId) : NaN;
    const entry = normalizeReview(req.body, typeof mediaType === 'string' && Object.hasOwn(CRITERIA, mediaType) ? CRITERIA[mediaType] : null);
    const external = mediaType==='music' ? externalMusic(exhibitId) : mediaType==='book' && externalBook(exhibitId);
    const validId = isExhibit ? typeof exhibitId === 'string' && (exhibitTitle(mediaType, exhibitId) || external) : Number.isSafeInteger(tmdbId) && tmdbId > 0;
    if (validId && staleExhibitForm(mediaType, req.body.criteria)) return res.status(400).json({ error: refreshRatingMessage });
    if (!validId || !entry)
      return res.status(400).json({ error: 'Проверьте материал, оценки и длину комментария (до 6000 символов)' });
    if (isExhibit && !validExhibitSteps(entry.criteria))
      return res.status(400).json({ error: 'По каждому критерию можно поставить оценку от 0 до 10 с шагом 0,5' });
    const { criteria, comment } = entry;
    const target = isExhibit ? { exhibitId } : { tmdbId };
    if (isExhibit) await Review.init(); // Do not publish until the unique index has been initialized.

    const existing = await Review.findOne({ userId: req.user.id, mediaType, ...target });
    if (existing) return res.status(isExhibit ? 409 : 400).json({ error: 'Вы уже оценили это произведение' });

    const snapshot = external ? (await discovery.get(mediaType==='book'?'books':'music',exhibitId)).title : null;
    const totalScore = calcTotal(criteria);
    const review = await Review.create({
      ...(snapshot?{exhibitTitleSnapshot:snapshot}:{}),
      userId: req.user.id,
      username: req.user.username,
      ...target, mediaType, criteria, comment, totalScore,
      signatureData: archiveSeal(req.user.id)
    });
    res.json(isExhibit ? exhibitReviewView(review, req.user.id) : reviewView(review));
  } catch (e) {
    if(e.client) return res.status(e.code).json({error:e.message});
    if (e.code === 11000) return res.status(isExhibit ? 409 : 400).json({ error: 'Вы уже оценили это произведение' });
    res.status(500).json({ error: 'Сервис временно недоступен. Попробуйте позже.' });
  }
});

app.put('/api/reviews/:id', auth, async (req, res) => {
  try {
    const review = await Review.findOne({ _id: req.params.id, userId: req.user.id });
    if (!review) return res.status(404).json({ error: 'Не найдено' });

    if (!signedBody(req.body)) return res.status(400).json({ error: 'Заверьте запись архивной печатью' });
    if (staleExhibitForm(review.mediaType, req.body.criteria)) return res.status(400).json({ error: refreshRatingMessage });
    const entry = normalizeReview(req.body, CRITERIA[review.mediaType]);
    if (!entry) return res.status(400).json({ error: 'Проверьте оценки и длину комментария (до 6000 символов)' });
    if (isExhibitType(review.mediaType) && !validExhibitSteps(entry.criteria))
      return res.status(400).json({ error: 'По каждому критерию можно поставить оценку от 0 до 10 с шагом 0,5' });
    const { criteria, comment } = entry;
    review.criteria   = criteria;
    review.comment    = comment;
    review.totalScore = calcTotal(criteria);
    await review.save();
    res.json(isExhibitType(review.mediaType) ? exhibitReviewView(review, req.user.id) : reviewView(review));
  } catch (e) {
    res.status(500).json({ error: 'Сервис временно недоступен. Попробуйте позже.' });
  }
});

app.delete('/api/reviews/:id', auth, async (req, res) => {
  try {
    await Review.findOneAndDelete({ _id: req.params.id, userId: req.user.id });
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: 'Сервис временно недоступен. Попробуйте позже.' });
  }
});

app.get('/api/reviews/:type/:id', async (req, res) => {
  try {
    const { type, id } = req.params;
    if (isExhibitType(type)) {
      res.set('Cache-Control', 'private, no-store');
      if (!exhibitTitle(type, id) && !(type==='book'?externalBook(id):externalMusic(id))) return res.status(404).json({ error: 'Экспонат не найден' });
      const viewerId = viewerFromBearer(req);
      if (req.get('Authorization') !== undefined && !viewerId)
        return res.status(401).json({ error: 'Срок входа истёк. Войдите снова.' });
      const reviews = await Review.find({ mediaType: type, exhibitId: id }).sort({ createdAt: -1 });
      return res.json(reviews.map(r => exhibitReviewView(r, viewerId)));
    }
    const reviews = await Review.find({ tmdbId: Number(id), mediaType: type }).sort({ createdAt: -1 });
    res.json(reviews.map(reviewView));
  } catch (e) {
    res.status(500).json({ error: 'Сервис временно недоступен. Попробуйте позже.' });
  }
});

// My reviews
app.get('/api/profile/reviews', auth, async (req, res) => {
  try {
    const type = req.query.type;
    const museumOnly = isExhibitType(type);
    const filter = { userId: req.user.id, mediaType: museumOnly ? type : legacyProfileType(type) };
    const reviews = await Review.find(filter).sort({ createdAt: -1 });
    if (museumOnly) return res.json(reviews.map(r => exhibitReviewView(r, req.user.id)));
    // enrich with TMDB data for cinema, RAWG for games
    const enriched = await Promise.all(reviews.map(async r => {
      try {
        if (r.mediaType === 'game') {
          const data = await rawg(`/games/${r.tmdbId}`);
          return {
            ...reviewView(r),
            title:            data.name,
            background_image: data.background_image,
            year:             (data.released || '').slice(0, 4)
          };
        } else {
          const data = await tmdb(`/${r.mediaType}/${r.tmdbId}`);
          return {
            ...reviewView(r),
            title:  data.title || data.name,
            poster: data.poster_path,
            year:   (data.release_date || data.first_air_date || '').slice(0, 4)
          };
        }
      } catch {
        return reviewView(r);
      }
    }));
    res.json(enriched);
  } catch (e) {
    res.status(500).json({ error: 'Сервис временно недоступен. Попробуйте позже.' });
  }
});

// ─── ARCHIVE ──────────────────────────────────────────────────────────────────
// Genre name map (TMDB ids → readable label)
const GENRE_NAMES = {
  28: 'Боевик', 12: 'Приключения', 16: 'Анимация', 35: 'Комедия',
  80: 'Криминал', 99: 'Документальное', 18: 'Драма', 10751: 'Семейное',
  14: 'Фэнтези', 36: 'История', 27: 'Ужасы', 10402: 'Музыка',
  9648: 'Детектив', 10749: 'Романтика', 878: 'Фантастика', 10770: 'ТВ-фильм',
  53: 'Триллер', 10752: 'Военное', 37: 'Вестерн',
  10759: 'Боевик и приключения', 10762: 'Детское', 10763: 'Новости',
  10764: 'Реалити', 10765: 'Фантастика и фэнтези', 10766: 'Мыльная опера',
  10767: 'Ток-шоу', 10768: 'Война и политика'
};

// Full archive — reviews enriched with poster, year, genres, director/creator
app.get('/api/profile/archive', auth, async (req, res) => {
  try {
    const reviews = await Review.find({ userId: req.user.id, mediaType: legacyProfileType() }).sort({ createdAt: -1 });
    const enriched = await Promise.all(reviews.map(async r => {
      // The legacy tmdbId field holds a RAWG ID for games. Do not mix provider IDs.
      if (r.mediaType === 'game') {
        const entry = {
          _id: r._id, tmdbId: r.tmdbId, mediaType: r.mediaType, totalScore: r.totalScore,
          comment: r.comment, criteria: r.criteria, createdAt: r.createdAt,
          title: `Игра №${r.tmdbId}`, background_image: null, poster: null, backdrop: null,
          year: '', genres: [], genreIds: [], director: null
        };
        try {
          const game = normalizeGame(await rawg(`/games/${r.tmdbId}`));
          entry.title = game.title || entry.title;
          entry.background_image = game.background_image;
          entry.year = (game.release_date || '').slice(0, 4);
          entry.genres = game.genres.map(genre => genre.name).filter(Boolean);
          // genreIds is consumed by TMDB recommendations, not the RAWG catalogue.
        } catch { /* The owner's review remains available if RAWG is offline. */ }
        return entry;
      }
      try {
        const [detail, credits] = await Promise.all([
          tmdb(`/${r.mediaType}/${r.tmdbId}`),
          tmdb(`/${r.mediaType}/${r.tmdbId}/credits`)
        ]);
        const director = r.mediaType === 'movie'
          ? credits.crew?.find(c => c.job === 'Director')?.name
          : (detail.created_by?.[0]?.name || credits.crew?.find(c => c.job === 'Executive Producer')?.name);
        return {
          _id:        r._id,
          tmdbId:     r.tmdbId,
          mediaType:  r.mediaType,
          totalScore: r.totalScore,
          comment:    r.comment,
          criteria:   r.criteria,
          createdAt:  r.createdAt,
          title:      detail.title || detail.name,
          poster:     detail.poster_path,
          backdrop:   detail.backdrop_path,
          year:       (detail.release_date || detail.first_air_date || '').slice(0, 4),
          genres:     (detail.genres || []).map(g => GENRE_NAMES[g.id] || g.name),
          genreIds:   (detail.genres || []).map(g => g.id),
          director:   director || null
        };
      } catch {
        return { ...reviewView(r), title: '???', year: '', genres: [], genreIds: [], director: null };
      }
    }));
    res.json(enriched);
  } catch (e) {
    res.status(500).json({ error: 'Сервис временно недоступен. Попробуйте позже.' });
  }
});

// Public profile — filtered by archive type
app.get('/api/profile/:username', async (req, res) => {
  try {
    const user = await User.findOne({ username: req.params.username }).select('_id username avatar createdAt');
    if (!user) return res.status(404).json({ error: 'Observer не найден' });

    const filter = { userId: user._id, mediaType: legacyProfileType(req.query.type) };
    const reviews = await Review.find(filter).sort({ createdAt: -1 });
    const enriched = await Promise.all(reviews.map(async r => {
      try {
        if (r.mediaType === 'game') {
          const data = await rawg(`/games/${r.tmdbId}`);
          return { ...reviewView(r), title: data.name, background_image: data.background_image, year: (data.released || '').slice(0,4) };
        } else {
          const data = await tmdb(`/${r.mediaType}/${r.tmdbId}`);
          return { ...reviewView(r), title: data.title || data.name, poster: data.poster_path };
        }
      } catch { return reviewView(r); }
    }));
    res.json({ user: { ...user.toObject(), signatureData: archiveSeal(user._id) }, reviews: enriched });
  } catch (e) {
    res.status(500).json({ error: 'Сервис временно недоступен. Попробуйте позже.' });
  }
});

// ─── ROOM REST API ────────────────────────────────────────────────────────────

// List rooms for the host
app.get('/api/rooms', auth, async (req, res) => {
  try {
    const list = await Room.find({ hostId: req.user.id }).sort({ createdAt: -1 });
    const enriched = list.map(r => ({
      code: r.code,
      title: r.title,
      members: rooms[r.code] ? rooms[r.code].clients.size : 0
    }));
    res.json(enriched);
  } catch(e) { res.status(500).json({ error: 'Сервис временно недоступен. Попробуйте позже.' }); }
});

// Create room
app.post('/api/rooms', auth, async (req, res) => {
  try {
    let code, tries = 0;
    do { code = genCode(); tries++; } while (await Room.exists({ code }) && tries < 10);
    const room = await Room.create({ code, hostId: req.user.id, hostName: req.user.username, title: req.body.title || '' });
    res.json({ code: room.code });
  } catch(e) { res.status(500).json({ error: 'Сервис временно недоступен. Попробуйте позже.' }); }
});

// Get room info (public — used for join verification)
app.get('/api/rooms/:code', async (req, res) => {
  try {
    const room = await Room.findOne({ code: req.params.code.toUpperCase() });
    if (!room) return res.status(404).json({ error: 'Комната не найдена' });
    res.json({ code: room.code, title: room.title, members: rooms[room.code]?.clients.size || 0 });
  } catch(e) { res.status(500).json({ error: 'Сервис временно недоступен. Попробуйте позже.' }); }
});

// Delete room
app.delete('/api/rooms/:code', auth, async (req, res) => {
  try {
    await Room.findOneAndDelete({ code: req.params.code.toUpperCase(), hostId: req.user.id });
    res.json({ ok: true });
  } catch(e) { res.status(500).json({ error: 'Сервис временно недоступен. Попробуйте позже.' }); }
});

// ─── RAWG API (GAMES) ─────────────────────────────────────────────────────────

const RAWG_BASE = 'https://api.rawg.io/api';
const RAWG_KEY  = process.env.RAWG_KEY || '';

async function rawg(path, params = {}) {
  const url = new URL(RAWG_BASE + path);
  url.searchParams.set('key', RAWG_KEY);
  Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
  const res = await fetch(url.toString());
  if (!res.ok) throw new Error(`RAWG ${res.status}: ${await res.text()}`);
  return res.json();
}

// Trending / most-played games this week
app.get('/api/games/trending', async (req, res) => {
  try {
    const data = await rawg('/games', {
      ordering: '-added',
      page_size: 20,
      exclude_additions: true,
    });
    res.json(normalizeGames(data.results));
  } catch(e) { res.status(500).json({ error: 'Сервис временно недоступен. Попробуйте позже.' }); }
});

// Catalogue with genre/sort/year/search filters
app.get('/api/games/catalogue', async (req, res) => {
  try {
    const { genre, sort = '-added', year_from, year_to, page = 1, search } = req.query;
    const params = {
      ordering: sort,
      page_size: 24,
      page,
      exclude_additions: true,
    };
    if (genre)     params.genres = genre;
    if (search)    params.search = search;
    if (year_from) params.dates = `${year_from}-01-01,${year_to || new Date().getFullYear()}-12-31`;
    const data = await rawg('/games', params);
    res.json({ results: normalizeGames(data.results), total_pages: Math.ceil((data.count || 0) / 24) });
  } catch(e) { res.status(500).json({ error: 'Сервис временно недоступен. Попробуйте позже.' }); }
});

// Game reviews
app.get('/api/games/:id/reviews', async (req, res) => {
  try {
    const reviews = await Review.find({ tmdbId: Number(req.params.id), mediaType: 'game' })
      .sort({ createdAt: -1 });
    res.json(reviews.map(reviewView));
  } catch(e) { res.status(500).json({ error: 'Сервис временно недоступен. Попробуйте позже.' }); }
});

// Game scores for a batch of IDs
app.get('/api/games/scores', async (req, res) => {
  try {
    const ids = (req.query.ids || '').split(',').map(Number).filter(Boolean);
    const reviews = await Review.find({ tmdbId: { $in: ids }, mediaType: 'game' });
    const result = {};
    ids.forEach(id => {
      const rr = reviews.filter(r => r.tmdbId === id);
      result[id] = rr.length
        ? parseFloat((rr.reduce((s,r) => s + r.totalScore, 0) / rr.length).toFixed(1))
        : null;
    });
    res.json(result);
  } catch(e) { res.status(500).json({ error: 'Сервис временно недоступен. Попробуйте позже.' }); }
});

// Game search
app.get('/api/games/search', async (req, res) => {
  try {
    const { q } = req.query;
    if (!q) return res.json([]);
    const data = await rawg('/games', { search: q, page_size: 8, exclude_additions: true });
    res.json(normalizeGames(data.results));
  } catch(e) { res.status(500).json({ error: 'Сервис временно недоступен. Попробуйте позже.' }); }
});

// Game detail
app.get('/api/games/:id', async (req, res) => {
  try {
    const [detail, screenshots, reviews] = await Promise.all([
      rawg(`/games/${req.params.id}`),
      rawg(`/games/${req.params.id}/screenshots`).catch(() => ({ results: [] })),
      Review.find({ tmdbId: Number(req.params.id), mediaType: 'game' }),
    ]);
    const avgScore = reviews.length
      ? parseFloat((reviews.reduce((s,r) => s + r.totalScore, 0) / reviews.length).toFixed(2))
      : null;
    res.json({
      ...normalizeGame(detail),
      screenshots: (screenshots.results || []).slice(0, 6).map(s => s.image),
      ourScore: avgScore,
      reviewCount: reviews.length,
    });
  } catch(e) { res.status(500).json({ error: 'Сервис временно недоступен. Попробуйте позже.' }); }
});

// Game criteria-avg for compare
app.get('/api/games/:id/criteria-avg', async (req, res) => {
  try {
    const reviews = await Review.find({ tmdbId: Number(req.params.id), mediaType: 'game' });
    const criteriaList = CRITERIA.game;
    const criteria = criteriaList.map((c, i) => {
      const scores = reviews.map(r => r.criteria[i]?.score).filter(v => typeof v === 'number');
      const avg = scores.length
        ? parseFloat((scores.reduce((s,v) => s+v, 0) / scores.length).toFixed(2))
        : null;
      return { name: c.name, multiplier: c.multiplier, independent: !!c.independent, avg };
    });
    const avgTotal = reviews.length
      ? parseFloat((reviews.reduce((s,r) => s + r.totalScore, 0) / reviews.length).toFixed(2))
      : null;
    res.json({ criteria, avgTotal, count: reviews.length });
  } catch(e) { res.status(500).json({ error: 'Сервис временно недоступен. Попробуйте позже.' }); }
});

// Normalize RAWG game → shape similar to TMDB for reuse
function normalizeGame(g) {
  const released = g.released || '';
  return {
    id:           g.id,
    title:        g.name,
    name:         g.name,
    overview:     g.description_raw || g.description || '',
    poster_path:  null,  // use background_image instead
    background_image: g.background_image || null,
    backdrop_path: null,
    release_date: released,
    vote_average: g.rating || 0,
    genres:       (g.genres || []).map(x => ({ id: x.id, name: x.name })),
    platforms:    (g.platforms || []).map(p => p.platform?.name).filter(Boolean),
    developers:   (g.developers || []).map(d => d.name),
    publishers:   (g.publishers  || []).map(p => p.name),
    metacritic:   g.metacritic || null,
    playtime:     g.playtime || null,  // avg hours
    esrb:         g.esrb_rating?.name || null,
  };
}
function normalizeGames(arr) { return (arr || []).map(normalizeGame); }

// ─── SPA FALLBACK ─────────────────────────────────────────────────────────────

app.get('/music', (req, res) => res.sendFile(path.join(publicDir, 'music.html')));
app.get('/vinyl-collection', (req, res) => res.sendFile(path.join(publicDir, 'vinyl-collection.html')));
app.get('/bookshelf', (req, res) => res.sendFile(path.join(publicDir, 'bookshelf.html')));

app.get('/game', (req, res) => {
  res.sendFile(path.join(publicDir, 'game.html'));
});

app.get('*', (req, res) => {
  if (req.path.startsWith('/api/') || req.path.startsWith('/museum-assets/') || req.path.includes('.')) return res.sendStatus(404);
  res.sendFile(path.join(publicDir, 'index.html'));
});

app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  const code = err.status === 413 ? 413 : err.status === 400 ? 400 : err.status === 404 ? 404 : 500;
  return res.status(code).json({ error: { 400: 'Некорректный запрос', 404: 'Не найдено', 413: 'Запрос слишком велик', 500: 'Сервис временно недоступен' }[code] });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`Server running on port ${PORT}`));
