const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const sqlite3 = require('sqlite3');

const app = express();

// Promisified helpers
function dbGet(sql, params) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => (err ? reject(err) : resolve(row)));
  });
}
function dbRun(sql, params) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) return reject(err);
      resolve(this);
    });
  });
}

app.use(cors());

app.use(express.json({ limit: '10mb' }));

const PORT = process.env.PORT || 3001;
const DATA_DIR = __dirname;
const DB_PATH = path.join(DATA_DIR, 'kadernet.sqlite');

fs.mkdirSync(DATA_DIR, { recursive: true });
const db = new sqlite3.Database(DB_PATH);


// Single-row state storage: payload JSON of the whole frontend db object
db.serialize(() => {
  db.run(`
    CREATE TABLE IF NOT EXISTS app_state (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      updated_at TEXT NOT NULL,
      payload TEXT NOT NULL
    );
  `);
});

/* ========================================================
   Routes
   - API stores the whole frontend db snapshot as JSON
   ======================================================== */


function getDefaultPayload() {
  return JSON.stringify({
    settings:{name:'Mon Entreprise',currency:'€',tax:20,phone:'',email:'',address:''},
    categories:[],
    warehouses:[],
    products:[],
    suppliers:[],
    customers:[],
    movements:[],
    purchases:[],
    invoices:[],
    counter:{p:1,c:1,w:1,s:1,cu:1,m:1,po:1,inv:1}
  });
}

app.get('/api/db', async (req, res) => {
  try {
    const row = await dbGet('SELECT payload FROM app_state WHERE id=1', []);
    if (!row || !row.payload) {
      const payloadStr = getDefaultPayload();
      await dbRun(
        'INSERT INTO app_state (id, updated_at, payload) VALUES (1, ?, ?) ',
        [new Date().toISOString(), payloadStr]
      );
      return res.json({ payload: JSON.parse(payloadStr) });
    }
    return res.json({ payload: JSON.parse(row.payload) });
  } catch (e) {
    return res.status(500).json({ error: String(e) });
  }
});



app.post('/api/db', (req, res) => {
  const payloadObj = req.body?.payload;
  if (!payloadObj) return res.status(400).json({ error: 'Missing payload' });

  const payload = JSON.stringify(payloadObj);
  db.prepare(
    'INSERT INTO app_state (id, updated_at, payload) VALUES (1, ?, ?) '
    + 'ON CONFLICT(id) DO UPDATE SET updated_at=excluded.updated_at, payload=excluded.payload'
  ).run(new Date().toISOString(), payload);

  res.json({ ok: true });
});

app.get('/health', (req, res) => res.json({ ok: true }));

app.listen(PORT, () => {
  console.log(`kadernet-api listening on http://localhost:${PORT}`);
  console.log(`SQLite: ${DB_PATH}`);
});

