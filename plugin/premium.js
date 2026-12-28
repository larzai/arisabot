const fs = require('fs')
const path = require('path')

const dbPath = path.join(__dirname, "../database/premium.json")
const OWNER_NUMBER = "@s.whatsapp.net"

// ==========================================
// INDEPENDENT PREMIUM AUTO-EXPIRY FUNCTION (FIXED!)
// ==========================================
async function checkAndClearExpiredPremiumUsers(sock) {
  try {
    if (!fs.existsSync(dbPath)) return
    if (!sock) return

    const content = fs.readFileSync(dbPath, 'utf8').trim()
    if (!content) return

    const parsed = JSON.parse(content)
    if (!parsed.premiumUser || !Array.isArray(parsed.premiumUser)) return

    const now = Date.now()
    const expiredUsers = [] // <--- Wajib di-define dulu di sini biar gak eror!

    // Filter aktif & kumpulin yang angkanya udah kelewat
    const validUsers = parsed.premiumUser.filter(user => {
      const userExpiredTime = Number(user.expiredAt)
      if (!user.expiredAt || isNaN(userExpiredTime)) return true
      if (now >= userExpiredTime) {
        expiredUsers.push(user) // Masukin ke daftar yang mau dikirimin chat
        return false
      }
      return true
    })

    // Jika beneran ada yang expired, eksekusi hapus & kirim chat
    if (expiredUsers.length > 0) {
      parsed.premiumUser = validUsers
      fs.writeFileSync(dbPath, JSON.stringify(parsed, null, 2))
      console.log(`[PREMIUM-CLEANER] Sukses menghapus ${expiredUsers.length} user premium yang expired.`);

      for (const expiredUser of expiredUsers) {
        try {
          await sock.sendMessage(expiredUser.phoneNumber, {
            text: "*Masa Premium Kamu Habis!*\n\nStatus Premium kamu sudah kedaluwarsa. Perpanjang kembali dengan mengetik *.buypremium* dan siapkan pembayaran sebesar *Rp8.000,00*."
          })
          await delay(1000)
        } catch (msgErr) {
          console.error(`Gagal mengirim notif expired ke ${expiredUser.phoneNumber}:`, msgErr.message)
        }
      }
    }
  } catch (err) {
    console.error("[PREMIUM-CLEANER ERROR]:", err.message)
  }
}

// ==========================================
// DATABASE UTILITY FUNCTIONS BROW
// ==========================================
function readDB() {
  if (!fs.existsSync(dbPath)) {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true })
    fs.writeFileSync(dbPath, JSON.stringify({ premiumUser: [] }, null, 2))
    return { premiumUser: [] }
  }
  const data = fs.readFileSync(dbPath, "utf8").trim()
  if (!data) {
    fs.writeFileSync(dbPath, JSON.stringify({ premiumUser: [] }, null, 2))
    return { premiumUser: [] }
  }
  return JSON.parse(data)
}

function writeDB(data) {
  fs.writeFileSync(dbPath, JSON.stringify(data, null, 2))
  return true
}

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

// ==========================================
// MAIN PREMIUM FEATURE HANDLER
// ==========================================
async function handlePremiumFeatures(sock, msg, from, rawSenderJid, cmd, args, localReply, helpers = {}) {
  const isGroup = from.endsWith("@g.us")
  const userText = (msg.message.conversation || msg.message.extendedTextMessage?.text || "").trim()

  if (!global.buyPremiumSession) {
    global.buyPremiumSession = {}
  }

  const keyAlt = msg.key?.remoteJidAlt || msg.key?.participantAlt
  let senderJid = rawSenderJid 
  if (keyAlt && keyAlt.endsWith('@s.whatsapp.net')) senderJid = keyAlt

  const pureSenderNumber = senderJid.replace("@s.whatsapp.net", "").split(':')[0]
  const isOwnerBot = senderJid === OWNER_NUMBER || pureSenderNumber === OWNER_NUMBER.split('@')[0]

  let cleanCmd = cmd.includes('\n') ? cmd.split('\n')[0].trim() : cmd;
  let cleanArgs = args;
  if (cmd.includes('\n')) {
    cleanArgs = userText.substring(userText.indexOf('\n')).trim();
  }

  const pureUserNumber = senderJid.split('@')[0].split(':')[0]

  // Interceptor Sesi .buypremium ditaruh di paling atas agar kata "ya/batal" tidak lolos atau macet
  if (global.buyPremiumSession[pureUserNumber] && !isGroup) {
    const currentStep = global.buyPremiumSession[pureUserNumber]
    const userReply = userText.toLowerCase().trim()

    if (userReply === 'batal') {
      delete global.buyPremiumSession[pureUserNumber]
      localReply("Pembelian Premium User telah dibatalkan.")
      return true
    }

    if (currentStep === 'tahap1') {
      if (['ya', 'y', 'iya'].includes(userReply)) {
        global.buyPremiumSession[pureUserNumber] = 'tahap2'
        localReply(
          "Kami akan menghubungi tim Arisa untuk menyiapkan pembelian. Harap siapkan uang senilai *Rp 8.000,00* untuk membeli premium user.\n\n" +
          "> Ketik: *ya* (untuk menyetujui & kirim ke owner)\n" +
          "> Ketik: *batal* (untuk membatalkan)"
        )
        return true
      }
      
      localReply("Pilihan tidak valid. Silakan ketik *ya* untuk lanjut atau *batal* untuk membatalkan.")
      return true
    }

    if (currentStep === 'tahap2') {
      if (['ya', 'y', 'iya'].includes(userReply)) {
        delete global.buyPremiumSession[pureUserNumber]
        
        if (helpers.reactWait) await helpers.reactWait()
        if (helpers.reactCustom) await helpers.reactCustom("📪")
        await delay(700)
        if (helpers.reactCustom) await helpers.reactCustom("📭")
        await delay(700)
        
        const teksKeOwner = `📢 *REQUEST UPGRADE PREMIUM BARU!*\n📱 Nomor: @${pureUserNumber}\n\nKetik jika lunas:\n.addpremuser ${pureUserNumber}`
        await sock.sendMessage("120363410511355103@g.us", { text: teksKeOwner })
        
        if (helpers.reactCustom) await helpers.reactCustom("📬")
        await delay(1000)
        if (helpers.reactCustom) await helpers.reactCustom("📫")
        await delay(700)
        
        localReply("Permintaan Upgrade Premium dikirim ke Owner!")
        return true
      }
      
      localReply("Pilihan tidak valid. Silakan ketik *ya* untuk mengirim ke owner atau *batal* untuk membatalkan.")
      return true
    }
  }

  // 1. COMMAND OWNER ACC PREMIUM (.addpremuser 628xxx)
  if (cleanCmd === 'addpremuser') {
    if (!isOwnerBot) return false
    let targetTarget = cleanArgs.trim()
    if (!targetTarget) {
      if (helpers.reactError) await helpers.reactError()
      localReply("Format salah. Contoh: `.addpremuser 6285xxx`")
      return true
    }

    if (!targetTarget.endsWith('@s.whatsapp.net')) {
      targetTarget = targetTarget.replace(/[^0-9]/g, '') + '@s.whatsapp.net'
    }

    const pureTargetNumber = targetTarget.replace("@s.whatsapp.net", "").split(':')[0]

    if (helpers.reactWait) await helpers.reactWait()
    
    // Panggil fungsi add lokal bawaan
    module.exports.addPremiumUser(targetTarget, 30)

    if (helpers.reactSuccess) await helpers.reactSuccess()
    localReply(
      `*SUKSES NYALAIN USER PREMIUM MANUAL!*\n\n` +
      `- No. WA: @${pureTargetNumber}\n` +
      `- Durasi Aktif: 1 Bulan (30 Hari)\n\n` +
      `Status Premium sukses disimpan di premium.json.`
    )
    localReply(`*Akun anda berhasil masuk ke Premium!*\n` +
      `- No. WA: @${pureTargetNumber}\n` +
      `- Durasi Aktif: 1 Bulan (30 Hari)`, targetTarget)
    return true
  }
  
  if (!global.buyPremiumCooldown) {
    global.buyPremiumCooldown = {};
  }
  
  // 2. COMMAND USER BUY PREMIUM (.buypremium)
  if (cleanCmd === 'buypremium') {
    if (isGroup) {
      if (helpers.reactSuccess) await helpers.reactSuccess()
      localReply("Hanya bisa digunakan pada Pesan Pribadi.")
      return true
    }

    // --- FITUR COOLDOWN 5 MENIT ---
    const now = Date.now();
    const cooldownTime = 5 * 60 * 1000; // 5 menit dalam milidetik

    if (global.buyPremiumCooldown[pureUserNumber]) {
      const lastUsed = global.buyPremiumCooldown[pureUserNumber];
      const remaining = cooldownTime - (now - lastUsed);

      if (remaining > 0) {
        const minutes = Math.ceil(remaining / 60000);
        localReply(`*Tunggu sebentar!*\n\nAnda sudah mengirimkan permintaan sebelumnya. Silakan tunggu sekitar *${minutes} menit* lagi sebelum mencoba mengetik *.buypremium* kembali.`);
        return true;
      }
    }
    
    // Cek apakah dia udah premium duluan
    const isAlreadyPrem = module.exports.isPremiumUser(senderJid)
    if (isAlreadyPrem) {
      if (helpers.reactSuccess) await helpers.reactSuccess()
      localReply(`*Akses Ditolak!*\n\nKamu sudah berstatus sebagai *Premium User*. Tidak perlu melakukan request lagi.`)
      return true
    }

    // Set waktu terakhir digunakan
    global.buyPremiumCooldown[pureUserNumber] = now;

    global.buyPremiumSession[pureUserNumber] = 'tahap1'

    const captionPremium = `⭐ *FITUR AKUN PREMIUM KANALISA* ⭐\n\n` +
      `Berikut adalah keuntungan yang akan Anda dapatkan:\n` +
      `- Limit harian jauh lebih banyak\n` +
      `- Akses ke beberapa fitur premium\n` +
      `- Kecepatan respon standar premium\n\n` +
      `Apakah anda ingin melanjutkan pembelian premium?\n\n` +
      `> Ketik: *ya* (untuk lanjut)\n` +
      `> Ketik: *batal* (untuk membatalkan)`

    const urlGambarPremium = "https://cdn.pixabay.com/photo/2016/11/23/13/40/iphone-1852901_1280.jpg"

    await sock.sendMessage(senderJid, {
      image: { url: urlGambarPremium },
      caption: captionPremium
    })

    return true
  }
  
  return false
}

setInterval(() => {
  checkAndClearExpiredPremiumUsers()
}, 60000)

module.exports = {
  handlePremiumFeatures,
  checkAndClearExpiredPremiumUsers,
  
  isPremiumUser: (userNumber) => {
    const db = readDB()
    const user = db.premiumUser.find(u => u.phoneNumber === userNumber)
    
    if (!user) return false
    const now = Date.now()
    const expiryTime = user.expiredAt
    
    if (now > expiryTime) {
      db.premiumUser = db.premiumUser.filter(u => u.phoneNumber !== userNumber)
      writeDB(db)
      return false
    }
    
    return true
  },
  
  addPremiumUser: (userNumber, durationDays = 30) => {
    const db = readDB()
    const userIndex = db.premiumUser.findIndex(u => u.phoneNumber === userNumber)
    
    const now = Date.now()
    const expiredAt = now + (durationDays * 24 * 60 * 60 * 1000)
    const premiumData = {
      phoneNumber: userNumber,
      purchaseDate: new Date(now).toISOString().split('T')[0],
      expiryDate: new Date(expiredAt).toISOString().split('T')[0],
      expiredAt: expiredAt
    }
    
    if (userIndex === -1) {
      db.premiumUser.push(premiumData)
    } else {
      db.premiumUser[userIndex] = premiumData
    }
    
    return writeDB(db)
  }
}
