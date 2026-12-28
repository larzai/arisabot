const fs = require('fs')
const path = require('path')

const dbPath = path.join(__dirname, "../database/antiLink.json")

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

module.exports = {
  isAntiLinkOn: (groupId) => {
    const db = readDB()
    return db.activeGroups.includes(groupId)
  },
  
  activateAntiLink: (groupId) => {
    const db = readDB()
    if (!db.activeGroups.includes(groupId)) {
      db.activeGroups.push(groupId)
      writeDB(db)
    }
    return true
  },
  
  deactivateAntiLink: (groupId) => {
    const db = readDB()
    db.activeGroups = db.activeGroups.filter(v => v !== groupId)
    writeDB(db)
    return true
  },
  
  checkLink: (text) => {
    if (!text) return false
    const linkRegex = /https?:\/\/[^\s]+/i
    return linkRegex.test(text)
  }
}
