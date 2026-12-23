const mysql = require('mysql2/promise');

let pool = null;
let connected = false;

function getConfig() {
  return {
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'fresnel_theodolite',
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    connectTimeout: 4000,
  };
}

async function initDatabase() {
  try {
    pool = mysql.createPool(getConfig());
    const conn = await pool.getConnection();
    await conn.ping();
    conn.release();
    connected = true;
    console.log('[DB] Connected to MySQL database:', getConfig().database);
    return true;
  } catch (err) {
    connected = false;
    console.warn(`[DB] MySQL unavailable (${err.code || err.message}). Running with frontend localStorage fallback.`);
    return false;
  }
}

function getPool() {
  if (!connected || !pool) return null;
  return pool;
}

function isDatabaseConnected() {
  return connected;
}

module.exports = {
  initDatabase,
  getPool,
  isDatabaseConnected,
};
