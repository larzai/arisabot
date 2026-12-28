const fs = require('fs')
const path = require('path')

const confessDbPath = path.join(__dirname, "../database/confess.json")

function readConfessDB() {
  if (!fs.existsSync(confessDbPath)) {
    fs.mkdirSync(path.dirname(confessDbPath), { recursive: true })
    fs.writeFileSync(confessDbPath, JSON.stringify({ pairs: {} }, null, 2))
    return { pairs: {} }
  }
  try {
    const data = fs.readFileSync(confessDbPath, "utf8").trim()
    return data ? JSON.parse(data) : { pairs: {} }
  } catch {
    return { pairs: {} }
  }
}

function writeConfessDB(data) {
  fs.writeFileSync(confessDbPath, JSON.stringify(data, null, 2))
}

// Fungsi membersihkan data confess yang dicuekin lebih dari 7 hari
function cleanExpiredConfess() {
  const db = readConfessDB()
  const now = Date.now()
  const sevenDaysMs = 7 * 24 * 60 * 60 * 1000
  let changed = false

  for (const target in db.pairs) {
    if (now - db.pairs[target].timestamp > sevenDaysMs) {
      delete db.pairs[target]
      changed = true
    }
  }
  if (changed) writeConfessDB(db)
}

async function handleConfessFeature(sock, msg, from, rawSenderJid, cmd, args, localReply, ctx, helpers) {
  const cleanCmd = cmd.toLowerCase().trim()
  cleanExpiredConfess() // Jalankan auto-clean setiap ada command masuk

  // ==========================================
  // 1. COMMAND: .confess <nomor> <pesan>
  // ==========================================
  if (/^(confess|confes)$/.test(cleanCmd)) {
    if (!(await helpers.requirePrivate())) return
    
    const text = String(args || "").trim()
    if (!text) {
      return localReply(`*Format Salah!*\nFormat: \`.confess nomor|pesan\`\nContoh: \`.confess 0857xxx|Aku suka sama kamu, mau jadi pacarku?\``)
    }

    // Split pake karakter pipe (|) biar aman dan rapi pemisahan nomor & pesannya
    const parts = text.split('|')
    const inputNomor = parts[0]?.trim()
    const pesanConfess = parts[1]?.trim()

    if (!inputNomor || !pesanConfess) {
      return localReply(`*Format Salah!*\nHarus pakai pemisah \`|\`.\nContoh: \`.confess 0857xxx | pesan kamu\``)
    }

    // Normalisasi Nomor Telepon ke JID WhatsApp Resmi
    let cleanNum = inputNomor.replace(/[^0-9]/g, '') // Buang spasi, strip (-), plus (+)
    if (cleanNum.startsWith('0')) {
      cleanNum = '62' + cleanNum.slice(1)
    } else if (cleanNum.startsWith('8')) {
      cleanNum = '62' + cleanNum
    }
    const targetJid = `${cleanNum}@s.whatsapp.net`

    if (targetJid === rawSenderJid) {
      return localReply("Masa confess ke nomor sendiri, kasian banget.")
    }

    const cost = 10
    if (!helpers.consumeLimit(cost)) return localReply("Limit habis!")
    if (helpers.reactWait) await helpers.reactWait()

    const db = readConfessDB()
    
    // Simpan session target (Target hanya bisa punya 1 request confess pending dalam satu waktu)
    db.pairs[targetJid] = {
      sender: rawSenderJid,
      pesan: pesanConfess,
      timestamp: Date.now()
    }
    writeConfessDB(db)

    // Kirim pesan rahasia ke target
    const targetMessage = `*Seseorang Mengirimkan Pesan Confess Rahasia Untukmu!*\n\n` +
                          `*" ${pesanConfess} "*\n\n` +
                          `───────────────────\n` +
                          `👉 Balas pesan ini dengan ketik:\n` +
                          `• \`.jawab <pesan kamu>\` (Untuk merespons balik dia)\n` +
                          `• \`.abaikan\` (Untuk menolak/menghapus pesan ini)`

    try {
      await sock.sendMessage(targetJid, { text: targetMessage, ...helpers.defaultContextInfo() })
      if (helpers.reactSuccess) await helpers.reactSuccess()
      return localReply("Pesan confess rahasia kamu telah berhasil terkirim ke target! Tinggal tunggu dia merespons ya.")
    } catch (err) {
      console.error("Gagal mengirim confess:", err)
      if (helpers.giveLimit) helpers.giveLimit(cost)
      if (helpers.reactError) await helpers.reactError()
      return localReply("Gagal mengirim pesan ke nomor target. Pastikan nomornya aktif dan terdaftar di WA.")
    }
  }

  // ==========================================
  // 2. COMMAND: .jawab <pesan balasan>
  // ==========================================
  if (cleanCmd === 'jawab') {
    if (!ctx.isPrivate) return
    
    const balasan = String(args || "").trim()
    const db = readConfessDB()

    // Cek apakah ada orang yang confess ke nomor yang ngetik ini
    const session = db.pairs[rawSenderJid]
    if (!session) {
      return localReply("Tidak ada kiriman confess pending yang ditujukan ke nomor kamu saat ini.")
    }

    if (!balasan) {
      return localReply("Masukkan teks balasan lu! Contoh: \`.jawab iya aku mau\`")
    }

    if (helpers.reactWait) await helpers.reactWait()

    // Kirim balasan ke si pengirim asli
    const replyToSender = `🔔 *Balasan Confess Rahasia Kamu Tiba!* 🔔\n\n` +
                          `Target yang kamu kirimkan confess tadi sudah menjawab:\n` +
                          `*" ${balasan} "*`

    try {
      await sock.sendMessage(session.sender, { text: replyToSender, ...helpers.defaultContextInfo() })
      
      // Hapus dari database karena sudah selesai dijawab
      delete db.pairs[rawSenderJid]
      writeConfessDB(db)

      if (helpers.reactSuccess) await helpers.reactSuccess()
      return localReply("Balasan kamu sudah diteruskan ke dia secara rahasia! Sesi confess ini ditutup.")
    } catch (err) {
      console.error("Gagal meneruskan jawaban confess:", err)
      if (helpers.reactError) await helpers.reactError()
      return localReply("Gagal meneruskan jawaban ke pengirim asli.")
    }
  }

  // ==========================================
  // 3. COMMAND: .abaikan
  // ==========================================
  if (cleanCmd === 'abaikan') {
    if (!ctx.isPrivate) return
    
    const db = readConfessDB()
    if (!db.pairs[rawSenderJid]) {
      return localReply("Tidak ada kiriman confess aktif yang perlu diabaikan.")
    }

    if (helpers.reactWait) await helpers.reactWait()
    try {
      await sock.sendMessage(db.pairs[rawSenderJid].sender, { 
        text: `*Status Confess*: Sayang sekali, confess rahasia kamu ke nomor tersebut telah diabaikan/ditolak.`,
        ...helpers.defaultContextInfo() 
      })
    } catch {}
    
    delete db.pairs[rawSenderJid]
    writeConfessDB(db)

    if (helpers.reactSuccess) await helpers.reactSuccess()
    return localReply("Sesi confess berhasil dihapus dan diabaikan.")
  }
}

module.exports = { handleConfessFeature }
