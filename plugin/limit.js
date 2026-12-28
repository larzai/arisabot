const fs = require('fs')
const path = require('path')

const limitDbPath = path.join(__dirname, "../database/limit.json")
const proDbPath = path.join(__dirname, "../database/pro.json")

// Fungsi mendapat tanggal hari ini format YYYY-MM-DD (Zona Waktu Jakarta)
const getTodayDate = () => new Date().toLocaleString("sv-SE", { timeZone: "Asia/Jakarta" }).split(" ")[0]

function readLimitDB() {
  if (!fs.existsSync(limitDbPath)) {
    fs.mkdirSync(path.dirname(limitDbPath), { recursive: true })
    fs.writeFileSync(limitDbPath, JSON.stringify({ users: {} }, null, 2))
    return { users: {} }
  }
  const data = fs.readFileSync(limitDbPath, "utf8").trim()
  if (!data) return { users: {} }
  return JSON.parse(data)
}

function writeLimitDB(data) {
  fs.writeFileSync(limitDbPath, JSON.stringify(data, null, 2))
}

/**
 * Logika Inti: Mengambil info limit sekaligus AUTO-RESET & AUTO-SYNC ROLE BARU
 */
function syncAndGetLimit(senderJid, isPremiumUser) {
  // FILTER: Tolak mentah-mentah jika JID berasal dari status WA atau pesan siaran/broadcast
  if (!senderJid || senderJid.endsWith('@broadcast')) {
    return { phoneNumber: senderJid, role: "Broadcast", remainingLimit: 0, lastResetDate: getTodayDate() }
  }

  const db = readLimitDB()
  const pureNumber = senderJid.split('@')[0].split(':')[0]
  const today = getTodayDate()

  // 1. Tentukan batas maksimal limit berdasarkan tingkatan akun saat ini
  let maxLimit = 50
  let userRole = "Default"

  // Cek database pro bawaan
  let isProUser = false
  try {
    if (fs.existsSync(proDbPath)) {
      const proDB = JSON.parse(fs.readFileSync(proDbPath, 'utf8') || '{"proUser":[]}')
      isProUser = proDB.proUser.some(u => u.phoneNumber.includes(pureNumber))
    }
  } catch (err) {
    console.error("Gagal cek role pro di limit.js:", err.message)
  }

  if (isProUser) {
    maxLimit = Infinity
    userRole = "Pro"
  } else if (isPremiumUser) {
    maxLimit = 500
    userRole = "Premium"
  }

  // 2. LOGIKA RESET JAM 00:00: Jika user belum terdaftar ATAU tanggal di DB beda dengan hari ini
  if (!db.users[pureNumber] || db.users[pureNumber].lastResetDate !== today) {
    db.users[pureNumber] = {
      phoneNumber: senderJid,
      role: userRole,
      remainingLimit: maxLimit,
      lastResetDate: today
    }
    writeLimitDB(db)
  } else {
    // Jika terdeteksi naik pangkat di hari yang sama (misal dari Default ke Premium)
    const oldRole = db.users[pureNumber].role
    
    if (oldRole !== userRole) {
      db.users[pureNumber].role = userRole
      
      // Jika naik ke Premium, beri tambahan selisih bonus limit dari jatah defaultnya
      if (userRole === "Premium" && oldRole === "Default") {
        db.users[pureNumber].remainingLimit += (500 - 50) 
      } else if (userRole === "Pro") {
        db.users[pureNumber].remainingLimit = Infinity
      }
    }
    
    writeLimitDB(db)
  }

  return db.users[pureNumber]
}

/**
 * Fungsi memotong limit user
 */
function consumeLimit(senderJid, isPremiumUser, cost = 1) {
  // FILTER: Jangan kurangi atau catat limit jika itu pesan broadcast/status
  if (!senderJid || senderJid.endsWith('@broadcast')) {
    return true 
  }

  const pureNumber = senderJid.split('@')[0].split(':')[0]
  
  // Sinkronisasi data dulu (sekalian auto-reset kalau udah lewat jam 00:00)
  const userData = syncAndGetLimit(senderJid, isPremiumUser)

  if (userData.role === "Pro" || userData.remainingLimit === Infinity) {
    return true // User Pro bebas limit
  }

  if (userData.remainingLimit < cost) {
    return false // Limit gak cukup
  }

  const db = readLimitDB()
  db.users[pureNumber].remainingLimit -= cost
  writeLimitDB(db)
  return true
}

/**
 * Fungsi Tambah/Top-up Limit Manual (Bisa dipanggil via Command Owner)
 */
function addManualLimit(targetJid, amount) {
  if (!targetJid || targetJid.endsWith('@broadcast')) return null

  const db = readLimitDB()
  const pureNumber = targetJid.split('@')[0].split(':')[0]
  const today = getTodayDate()

  if (!db.users[pureNumber]) {
    db.users[pureNumber] = {
      phoneNumber: targetJid,
      role: "Default",
      remainingLimit: 50 + amount,
      lastResetDate: today
    }
  } else {
    if (db.users[pureNumber].remainingLimit !== Infinity) {
      db.users[pureNumber].remainingLimit += amount
    }
  }

  writeLimitDB(db)
  return db.users[pureNumber]
}

module.exports = {
  syncAndGetLimit,
  consumeLimit,
  addManualLimit
}
