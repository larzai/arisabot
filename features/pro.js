const fs = require('fs')
const path = require('path')
const axios = require('axios')
const crypto = require('crypto')

const dbPath = path.join(__dirname, "../database/pro.json")

// ==========================================
// CONFIGURATION: GITHUB REPOSITORY SPECIAL
// ==========================================
const GITHUB_TOKEN = ""
const REPO_OWNER = "larzai"
const REPO_NAME = "Kanalisa-Account"
const OWNER_NUMBER = "@s.whatsapp.net" 

// Cache Sementara untuk pendaftaran OTP (Biar gak langsung nembak GitHub)
const otpCache = new Map()

// ==========================================
// INDEPENDENT AUTO-EXPIRY FUNCTION
// ==========================================
async function checkAndClearExpiredProUsers(sock) {
  try {
    if (!fs.existsSync(dbPath)) return
    if (!sock) return
    
    const content = fs.readFileSync(dbPath, 'utf8').trim()
    if (!content) return
    
    const parsed = JSON.parse(content)
    if (!parsed.proUser || !Array.isArray(parsed.proUser)) return
    
    const now = Date.now()
    const expiredUsers = []
    
    const validUsers = parsed.proUser.filter(user => {
      const userExpiredTime = Number(user.expiredAt)
      if (!user.expiredAt || isNaN(userExpiredTime)) return true
      
      if (now >= userExpiredTime) {
        expiredUsers.push(user)
        return false
      }
      return true
    })
    
    if (expiredUsers.length > 0) {
      parsed.proUser = validUsers
      fs.writeFileSync(dbPath, JSON.stringify(parsed, null, 2))
      console.log(`[PRO-CLEANER] Sukses menghapus ${expiredUsers.length} user yang masa pro-nya habis.`)
      
      for (const expiredUser of expiredUsers) {
        try {
          await sock.sendMessage(expiredUser.phoneNumber, {
            text: "*Masa Pro Kamu Habis!*\n\nStatus Pro kamu sudah kedaluwarsa. Perpanjang kembali dengan mengetik *.buypro* dan siapkan pembayaran sebesar *Rp15.000,00*."
          })
          await delay(1000)
        } catch (msgErr) {
          console.error(`Gagal mengirim notif expired ke ${expiredUser.phoneNumber}:`, msgErr.message)
        }
      }
    }
  } catch (err) {
    console.error("[PRO-CLEANER ERROR]:", err.message)
  }
}

// ==========================================
// DATABASE UTILITY FUNCTIONS
// ==========================================
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function readLocalPro() {
  try {
    if (!fs.existsSync(dbPath)) {
      fs.mkdirSync(path.dirname(dbPath), { recursive: true })
      fs.writeFileSync(dbPath, JSON.stringify({ proUser: [] }, null, 2))
      return { proUser: [] }
    }
    const content = fs.readFileSync(dbPath, 'utf8').trim()
    if (!content) return { proUser: [] }
    const parsed = JSON.parse(content)
    if (!parsed.proUser || !Array.isArray(parsed.proUser)) {
      parsed.proUser = []
    }
    return parsed
  } catch (err) {
    return { proUser: [] }
  }
}

function saveToLocalPro(phoneNumber, kanalisaId, durationDays = 30) {
  const db = readLocalPro()
  const now = Date.now()
  const expiredAt = now + (durationDays * 24 * 60 * 60 * 1000)

  const purchaseDate = new Date(now).toISOString().split('T')[0]
  const expiryDate = new Date(expiredAt).toISOString().split('T')[0]

  const pureInputNumber = phoneNumber.split('@')[0].split(':')[0]
  const formattedJid = `${pureInputNumber}@s.whatsapp.net`

  db.proUser = db.proUser.filter(u => (u.phoneNumber || "").split('@')[0].split(':')[0] !== pureInputNumber)
  
  db.proUser.push({ 
    phoneNumber: formattedJid, 
    kanalisaId,
    purchaseDate,
    expiryDate,
    expiredAt 
  })
  
  fs.writeFileSync(dbPath, JSON.stringify(db, null, 2))
}

async function uploadNewAccountToGithub(kanalisaId, phoneNumber, accountData) {
  const pureNumber = phoneNumber.replace("@s.whatsapp.net", "").split(':')[0]
  
  const fullPayload = {
    status: 200,
    success: true,
    message: "KanalisaID Account Verified Successfully",
    data: {
      account: { kanalisaId: kanalisaId, status: "active" },
      profile: {
        username: accountData.username,
        fullName: accountData.username + " Account",
        email: accountData.email,
        emailVerified: true,
        phoneNumber: pureNumber,
        birthDate: accountData.birthDate,
        avatar: `https://authkanalisa.rifaldo.my.id/assets/avatars/default.png`
      }
    }
  }

  const githubPath = `users/${kanalisaId}-${pureNumber}.json`
  const contentBase64 = Buffer.from(JSON.stringify(fullPayload, null, 2)).toString('base64')

  await axios.put(
    `https://api.github.com/repos/${REPO_OWNER}/${REPO_NAME}/contents/${githubPath}`,
    {
      message: `Register New Account: ${kanalisaId}-${pureNumber}`,
      content: contentBase64
    },
    { headers: { Authorization: `token ${GITHUB_TOKEN}`, Accept: 'application/vnd.github.v3+json' } }
  )
}

async function findFullFileNameByPhone(pureNumber) {
  try {
    const listUrl = `https://api.github.com/repos/${REPO_OWNER}/${REPO_NAME}/contents/users`
    const res = await axios.get(listUrl, {
      headers: { Authorization: `token ${GITHUB_TOKEN}`, Accept: 'application/vnd.github.v3+json' }
    })
    if (Array.isArray(res.data)) {
      const targetFile = res.data.find(file => file.name.endsWith(`-${pureNumber}.json`))
      return targetFile ? targetFile.name : null
    }
    return null
  } catch (err) {
    return null
  }
}

// ==========================================
// MAIN FEATURE HANDLER
// ==========================================
async function handleProFeatures(sock, msg, from, rawSenderJid, cmd, args, localReply, helpers = {}) {
  const isGroup = from.endsWith("@g.us")
  const userText = (msg.message.conversation || msg.message.extendedTextMessage?.text || "").trim()

  if (!global.buyProSession) {
    global.buyProSession = {}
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

  // Interceptor Sesi .buypro ditaruh paling atas agar tidak menabrak / terlewat interceptor OTP
  if (global.buyProSession[pureUserNumber] && !isGroup) {
    const currentStep = global.buyProSession[pureUserNumber]
    const userReply = userText.toLowerCase().trim()
  
    if (userReply === 'batal') {
      delete global.buyProSession[pureUserNumber]
      localReply("Pembelian Pro User telah dibatalkan.")
      return true
    }
  
    if (currentStep === 'tahap1') {
      if (['ya', 'y', 'iya'].includes(userReply)) {
        global.buyProSession[pureUserNumber] = 'tahap2'
        localReply(
          "Kami akan menghubungi tim Arisa untuk menyiapkan pembelian. Harap siapkan uang senilai *Rp 15.000,00* untuk membeli pro user.\n\n" +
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
        delete global.buyProSession[pureUserNumber]
        
        if (helpers.reactWait) await helpers.reactWait()
        if (helpers.reactCustom) await helpers.reactCustom("📪")
        await delay(700)
        if (helpers.reactCustom) await helpers.reactCustom("📭")
        await delay(700)
        
        const teksKeOwner = `📢 *REQUEST UPGRADE PRO BARU!*\n📱 Nomor: @${pureUserNumber}\n\nKetik jika lunas:\n.addprouser ${pureUserNumber}`
        await sock.sendMessage("120363428951239416@g.us", { text: teksKeOwner })
        
        if (helpers.reactCustom) await helpers.reactCustom("📬")
        await delay(1000)
        if (helpers.reactCustom) await helpers.reactCustom("📫")
        await delay(700)
        
        localReply("Permintaan Upgrade Pro dikirim ke Owner!")
        return true
      }
      
      localReply("Pilihan tidak valid. Silakan ketik *ya* untuk mengirim ke owner atau *batal* untuk membatalkan.")
      return true
    }
  }

  // ----------------------------------------------------
  // INTERCEPTOR OTP: Mengecek Apakah User Sedang Menunggu Kode OTP
  // ----------------------------------------------------
  if (otpCache.has(pureSenderNumber) && !cleanCmd.startsWith('create-kanalisa-account') && !isGroup) {
    const session = otpCache.get(pureSenderNumber)
    const inputOtp = userText.replace(/[^0-9]/g, '').trim()

    if (inputOtp === session.otp) {
      if (helpers.reactWait) await helpers.reactWait()
      localReply("Kode OTP Benar! Menautkan akun dan memproses verifikasi ke cloud server...")

      try {
        let newKanalisaId = ""
        while (newKanalisaId.length < 32) { newKanalisaId += crypto.randomInt(0, 10).toString() }

        // Kirim ke GitHub HANYA SETELAH OTP VALID
        await uploadNewAccountToGithub(newKanalisaId, senderJid, session.accountData)
        
        otpCache.delete(pureSenderNumber) // Hapus session karena sukses

        if (helpers.reactSuccess) await helpers.reactSuccess()
        localReply(`*AKUN BERHASIL DI-VERIFIKASI!*\n\nSelamat! Kamu telah berhasil membuat Kanalisa Account secara instan.\n\n*Cek info akun dengan mengetik:* .cek-account`)
        return true
      } catch (err) {
        console.error(err)
        if (helpers.reactError) await helpers.reactError()
        return localReply("Gagal menyimpan data ke cloud github server.")
      }
    } else {
      session.attempts += 1
      const sisaKesempatan = 3 - session.attempts

      if (session.attempts >= 3) {
        otpCache.delete(pureSenderNumber)
        if (helpers.reactError) await helpers.reactError()
        localReply("*Verifikasi Gagal!*\nKamu telah salah memasukkan kode OTP sebanyak 3 kali. Silakan lakukan registrasi dari awal kembali menggunakan perintah *.create-kanalisa-account*.")
        return true
      } else {
        if (helpers.reactError) await helpers.reactError()
        localReply(`*Kode OTP Salah!*\nKode yang kamu masukkan tidak cocok. Sisa kesempatan kamu *${sisaKesempatan} kali* lagi sebelum sesi hangus.`)
        return true
      }
    }
  }

  // 1. COMMAND ADMIN ACC
  if (cleanCmd === 'addprouser') {
    if (!isOwnerBot) return false
    let targetTarget = cleanArgs.trim()
    if (!targetTarget) {
      if (helpers.reactError) await helpers.reactError()
      localReply("Format salah. Contoh: `.addprouser 6285xxx`")
      return true
    }

    if (!targetTarget.endsWith('@s.whatsapp.net')) {
      targetTarget = targetTarget.replace(/[^0-9]/g, '') + '@s.whatsapp.net'
    }

    const pureTargetNumber = targetTarget.replace("@s.whatsapp.net", "").split(':')[0]

    if (helpers.reactWait) await helpers.reactWait()
    const fullFileName = await findFullFileNameByPhone(pureTargetNumber)

    if (!fullFileName) {
      if (helpers.reactError) await helpers.reactError()
      localReply("Gagal! Nomor tersebut belum pernah terdaftar lewat *.create-kanalisa-account*")
      return true
    }

    const targetId = fullFileName.split('-')[0]
    saveToLocalPro(targetTarget, targetId, 30)

    if (helpers.reactSuccess) await helpers.reactSuccess()
    localReply(
      `*SUKSES NYALAIN USER PRO MANUAL!*\n\n` +
      `- No. WA: @${pureTargetNumber}\n` +
      `- ID Akun: \`${targetId}\`\n` +
      `- Durasi Aktif: 1 Bulan (30 Hari)\n\n` +
      `Status Pro sukses disimpan di pro.json.`
    )
    localReply(`*Akun anda berhasil masuk ke Pro!*\n` +
      `- No. WA: @${pureTargetNumber}\n` +
      `- ID Akun: \`${targetId}\`\n` +
      `- Durasi Aktif: 1 Bulan (30 Hari)`, targetTarget)
    return true
  }
  
  // 2. COMMAND PEMBUATAN AKUN (DENGAN CONTEXT OTP)
  if (cleanCmd === 'create-kanalisa-account') {
    if (isGroup) {
      if (helpers.reactSuccess) await helpers.reactSuccess()
      localReply("Hanya bisa digunakan pada Pesan Pribadi.")
      return true
    }
    
    if (helpers.reactWait) await helpers.reactWait()
    const hasFile = await findFullFileNameByPhone(pureSenderNumber)
    if (hasFile) {
      if (helpers.reactError) await helpers.reactError()
      return localReply(`*Nomor Sudah Terdaftar!* Gunakan perintah *.cek-account* untuk info detail.`)
    }
    
    const inputPayload = cleanArgs.trim()
    
    if (!inputPayload) {
      if (helpers.reactSuccess) await helpers.reactSuccess()
      let templateTeks = `*FORM REGISTRASI KANALISA ACCOUNT*\n\n`
      templateTeks += `Silakan salin teks di bawah ini, isi datanya dengan benar, lalu kirim kembali:\n\n`
      templateTeks += `.create-kanalisa-account\n`
      templateTeks += `Username: nama_anda\n`
      templateTeks += `Email: contoh@email.com\n`
      templateTeks += `Tanggal Lahir: YYYY-MM-DD\n\n`
      templateTeks += `_Silahkan kirim informasi dengan benar! Kami menyarankan anda menggunakan tanggal lahir asli, kami memperbolehkan berapapun umur anda._`
      return localReply(templateTeks)
    }

    const usernameRegex = /Username\s*:\s*([^\n]+)/i
    const emailRegex = /Email\s*:\s*([^\n]+)/i
    const birthDateRegex = /Tanggal\s*Lahir\s*:\s*([^\n]+)/i

    const matchUsername = inputPayload.match(usernameRegex)
    const matchEmail = inputPayload.match(emailRegex)
    const matchBirthDate = inputPayload.match(birthDateRegex)

    if (!matchUsername || !matchEmail || !matchBirthDate) {
      if (helpers.reactError) await helpers.reactError()
      return localReply(`*Format Salah!*\n\nHarap ikuti template pengisian dengan benar (Gunakan titik dua ':' sebagai pemisah). Ketik *.create-kanalisa-account* tanpa teks untuk melihat contoh template.`)
    }

    const usernameInput = matchUsername[1].trim().toLowerCase().replace(/\s+/g, '')
    const emailInput = matchEmail[1].trim()
    const birthDateInput = matchBirthDate[1].trim()

    if (usernameInput.length < 3 || /[^a-z0-9_]/.test(usernameInput)) {
      if (helpers.reactError) await helpers.reactError()
      return localReply(`*Username Tidak Valid!*\n- Minimal 3 karakter.\n- Hanya boleh huruf kecil, angka, dan underscore (_).\n- Tidak boleh mengandung spasi.`)
    }

    const emailValidationRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    if (!emailValidationRegex.test(emailInput)) {
      if (helpers.reactError) await helpers.reactError()
      return localReply(`*Email Tidak Valid!*\nPastikan format email benar dan memiliki lambang '@' serta domain penyedia (contoh: .com, .id).`)
    }

    const dateValidationRegex = /^\d{4}-\d{2}-\d{2}$/
    if (!dateValidationRegex.test(birthDateInput)) {
      if (helpers.reactError) await helpers.reactError()
      return localReply(`*Tanggal Lahir Gagal!*\nFormat wajib menggunakan angka dengan struktur: *YYYY-MM-DD* (Contoh: 2002-05-17).`)
    }

    const parseDateCheck = new Date(birthDateInput)
    if (isNaN(parseDateCheck.getTime())) {
      if (helpers.reactError) await helpers.reactError()
      return localReply(`*Tanggal Lahir Gak Masuk Akal!*\nTanggal yang kamu masukkan tidak ada di sistem kalender asli.`)
    }

    // GENERATE KODE OTP 6 DIGIT ANGKA
    const generatedOtp = crypto.randomInt(100000, 999999).toString()

    // SIMPAN DATA KE CACHE (BELUM MASUK GITHUB)
    otpCache.set(pureSenderNumber, {
      otp: generatedOtp,
      attempts: 0,
      accountData: {
        username: usernameInput,
        email: emailInput,
        birthDate: birthDateInput
      }
    })

    if (helpers.reactSuccess) await helpers.reactSuccess()
    
    // Kirim Kode OTP via WhatsApp Pribadi ke User
    await sock.sendMessage(senderJid, {
      text: `🔐 *KODE VERIFIKASI KANALISA ID*\n\nBerikut adalah kode OTP pendaftaran akun kamu:\n\n*${generatedOtp}*\n\nSilakan langsung balas/ketik angka kode OTP tersebut di sini untuk menyelesaikan proses verifikasi pembuatan akun.`
    })
    
    return true
  }
  
  // 3. COMMAND CHECK ACCOUNT INFO
  if (cleanCmd === 'cek-account') {
    if (isGroup) {
      if (helpers.reactSuccess) await helpers.reactSuccess()
      localReply("Hanya bisa digunakan pada Pesan Pribadi.")
      return true
    }
    
    const db = readLocalPro()
    const checkLocalPro = db.proUser.find(u => (u.phoneNumber || "").split('@')[0].split(':')[0] === pureSenderNumber)
    
    try {
      if (helpers.reactWait) await helpers.reactWait()
      
      const fullFileName = await findFullFileNameByPhone(pureSenderNumber)
      
      if (!fullFileName) {
        if (helpers.reactError) await helpers.reactError()
        return localReply("*Akun Tidak Ditemukan!* Kamu belum terdaftar di Kanalisa Account.")
      }

      const githubApiUrl = `https://api.github.com/repos/${REPO_OWNER}/${REPO_NAME}/contents/users/${fullFileName}`
      const response = await axios.get(githubApiUrl, {
        headers: { Authorization: `token ${GITHUB_TOKEN}`, Accept: 'application/vnd.github.v3+json' }
      })

      const base64Content = response.data.content
      const decodedString = Buffer.from(base64Content, 'base64').toString('utf8')
      const resData = JSON.parse(decodedString)

      const accInfo = resData.data.account
      const profInfo = resData.data.profile
      const currentRole = checkLocalPro ? "Pro User 👑" : accInfo.role
      const targetId = fullFileName.split('-')[0]

      let infoTeks = 
        `*INFORMASI AKUN KANALISA ID*\n` +
        `- 📝 *Username:* ${profInfo.username}\n` +
        `- 📱 *No. Telepon:* ${profInfo.phoneNumber}\n` +
        `- 📧 *Email:* ${profInfo.email}\n` +
        `- 🎂 *Tgl Lahir:* ${profInfo.birthDate}\n` +
        `- 🛡️ *Role Akun:* ${currentRole}\n` +
        `- 🟢 *Status:* ${accInfo.status}\n`

      if (checkLocalPro) {
        infoTeks += `- 📅 *Tgl Pembelian:* ${checkLocalPro.purchaseDate}\n` +
                    `- ⏳ *Expired Pada:* ${checkLocalPro.expiryDate}\n`
      }

      infoTeks += `\n🔗 *Kanalisa ID:*\n\`${targetId}\``

      if (helpers.reactSuccess) await helpers.reactSuccess()
      localReply(infoTeks)
      return true
    } catch (err) {
      if (helpers.reactError) await helpers.reactError()
      return localReply("Terjadi kesalahan saat membaca dokumen akun di cloud server.")
    }
  }
  
  if (!global.buyProCooldown) {
    global.buyProCooldown = {};
  }
  
  // 4. COMMAND USER BUY PRO
  if (cleanCmd === 'buypro') {
    if (isGroup) {
      if (helpers.reactSuccess) await helpers.reactSuccess()
      localReply("Hanya bisa digunakan pada Pesan Pribadi.")
      return true
    }
    
    // --- FITUR COOLDOWN 5 MENIT ---
    const now = Date.now();
    const cooldownTime = 5 * 60 * 1000; // 5 menit

    if (global.buyProCooldown[pureUserNumber]) {
      const lastUsed = global.buyProCooldown[pureUserNumber];
      const remaining = cooldownTime - (now - lastUsed);

      if (remaining > 0) {
        const minutes = Math.ceil(remaining / 60000);
        localReply(`*Tunggu sebentar!*\n\nAnda sudah mengirimkan permintaan sebelumnya. Silakan tunggu sekitar *${minutes} menit* lagi sebelum mencoba mengetik *.buypro* kembali.`);
        return true;
      }
    }
    // ------------------------------
    
    const hasFile = await findFullFileNameByPhone(pureUserNumber)
    if (!hasFile) {
      if (helpers.reactError) await helpers.reactError()
      localReply(`*Akses Ditolak!*\n\nKamu belum terdaftar di *Kanalisa Account*. Silakan buat akun terlebih dahulu sebelum membeli Pro menggunakan perintah:\n\n*.create-kanalisa-account*`)
      return true
    }
    
    const db = readLocalPro()
    const checkLocalPro = db.proUser.find(u => (u.phoneNumber || "").split('@')[0].split(':')[0] === pureUserNumber)
    
    if (checkLocalPro) {
      if (helpers.reactSuccess) await helpers.reactSuccess()
      localReply(`*Akses Ditolak!*\n\nKamu sudah berstatus sebagai *Pro User* hingga tanggal ${checkLocalPro.expiryDate}. Tidak perlu melakukan request lagi.`)
      return true
    }
    
    // Set waktu terakhir digunakan setelah semua validasi lolos
    global.buyProCooldown[pureUserNumber] = now;
    global.buyProSession[pureUserNumber] = 'tahap1'
    
    const captionPro = `⭐ *FITUR AKUN PRO KANALISA* ⭐\n\n` +
      `Berikut adalah keuntungan yang akan Anda dapatkan:\n` +
      `- Akses penuh tanpa limit harian bot\n` +
      `- Prioritas pemrosesan data (lebih cepat)\n` +
      `- Fitur premium eksklusif khusus Pro User\n` +
      `- Lencana Pro\n\n` +
      `Apakah anda ingin melanjutkan pembelian pro?\n\n` +
      `> Ketik: *ya* (untuk lanjut)\n` +
      `> Ketik: *batal* (untuk membatalkan)`
    
    const urlGambarPro = "https://cdn.pixabay.com/photo/2016/11/23/13/40/iphone-1852901_1280.jpg" 
    
    await sock.sendMessage(senderJid, { 
      image: { url: urlGambarPro }, 
      caption: captionPro 
    })
    
    return true
  }
  
  return false
}

async function getCloudAccount(senderJid) {
  try {
    const pureNumber = senderJid.replace("@s.whatsapp.net", "").split(':')[0]
    const db = readLocalPro()
    const checkLocalPro = db.proUser.find(u => (u.phoneNumber || "").split('@')[0].split(':')[0] === pureNumber)
    
    const fullFileName = await findFullFileNameByPhone(pureNumber)
    if (!fullFileName) return null

    const githubApiUrl = `https://api.github.com/repos/${REPO_OWNER}/${REPO_NAME}/contents/users/${fullFileName}`
    const response = await axios.get(githubApiUrl, {
      headers: { Authorization: `token ${GITHUB_TOKEN}`, Accept: 'application/vnd.github.v3+json' }
    })
    const base64Content = response.data.content
    const decodedString = Buffer.from(base64Content, 'base64').toString('utf8')
    const resData = JSON.parse(decodedString)
    return resData && resData.data ? resData.data : null
  } catch (err) {
    return null
  }
}

module.exports = { handleProFeatures, getCloudAccount, checkAndClearExpiredProUsers }
