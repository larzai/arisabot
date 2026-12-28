const fs = require('fs')
const path = require('path')

const dbPath = path.join(__dirname, "../database/antiToxic.json")
const kataKasarPath = path.join(__dirname, "../database/kataKasar.json") // Mengubah nama agar lebih jelas

function readDB() {
  if (!fs.existsSync(dbPath)) {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true })
    fs.writeFileSync(dbPath, JSON.stringify({ activeGroups: [] }, null, 2))
  }
  const data = fs.readFileSync(dbPath, "utf8")
  return JSON.parse(data)
}

function writeDB(data) {
  fs.writeFileSync(dbPath, JSON.stringify(data, null, 2))
  return true
}

function getKataKasar() {
  if (!fs.existsSync(kataKasarPath)) {
    fs.mkdirSync(path.dirname(kataKasarPath), { recursive: true })
    fs.writeFileSync(kataKasarPath, JSON.stringify([], null, 2))
    return []
  }
  const data = fs.readFileSync(kataKasarPath, "utf8")
  return JSON.parse(data)
}

module.exports = {
  isAntiToxicOn: (groupId) => {
    const db = readDB()
    return db.activeGroups.includes(groupId)
  },
  
  activateAntiToxic: (groupId) => {
    const db = readDB()
    if (!db.activeGroups.includes(groupId)) {
      db.activeGroups.push(groupId)
      writeDB(db)
    }
    return true
  },
  
  deactivateAntiToxic: (groupId) => {
    const db = readDB()
    db.activeGroups = db.activeGroups.filter(v => v !== groupId)
    writeDB(db)
    return true
  },
  
  checkToxic: (text) => {
    const pesan = text.toLowerCase()
    const listKata = getKataKasar()
    return listKata.some(kata => new RegExp(`\\b${kata}\\b|${kata}`, 'i').test(pesan))
  }
}
