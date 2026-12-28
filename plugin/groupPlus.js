const fs = require('fs')
const path = require('path')

const dbPath = path.join(__dirname, "../database/groupPlus.json")
const OWNER_NUMBER = "6285768019887@s.whatsapp.net"

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

// ==========================================
// INDEPENDENT GROUP PLUS AUTO-EXPIRY FUNCTION
// ==========================================
async function checkAndClearExpiredGroupPlus(sock) {
  try {
    if (!fs.existsSync(dbPath)) return
    if (!sock) return

    const content = fs.readFileSync(dbPath, 'utf8').trim()  
    if (!content) return  

    const parsed = JSON.parse(content)  
    if (!parsed.groupPlus || !Array.isArray(parsed.groupPlus)) return  

    const now = Date.now()  
    const expiredGroups = [] 

    const validGroups = parsed.groupPlus.filter(group => {  
      const groupExpiredTime = Number(group.expiredAt)  
      if (!group.expiredAt || isNaN(groupExpiredTime)) return true  
      if (now >= groupExpiredTime) {  
        expiredGroups.push(group) 
        return false  
      }  
      return true  
    })  

    if (expiredGroups.length > 0) {  
      parsed.groupPlus = validGroups  
      fs.writeFileSync(dbPath, JSON.stringify(parsed, null, 2))  
      console.log(`[GROUPPLUS-CLEANER] Sukses menghapus ${expiredGroups.length} status Group Plus yang expired.`);  

      for (const expiredGroup of expiredGroups) {  
        try {  
          await sock.sendMessage(expiredGroup.groupId, {  
            text: "*Masa Aktif Group Plus Habis!*\n\nStatus Group Plus pada grup ini sudah kedaluwarsa. Perpanjang kembali dengan menghubungi Owner atau ketik *.buygroupplus* agar grup tetap menikmati fitur Group Plus harian."  
          })  
          await delay(1000)  
        } catch (msgErr) {  
          console.error(`Gagal mengirim notif expired ke ${expiredGroup.groupId}:`, msgErr.message)  
        }  
      }  
    }
  } catch (err) {
    console.error("[GROUPPLUS-CLEANER ERROR]:", err.message)
  }
}

// ==========================================
// DATABASE UTILITY FUNCTIONS
// ==========================================
function readDB() {
  if (!fs.existsSync(dbPath)) {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true })
    fs.writeFileSync(dbPath, JSON.stringify({ groupPlus: [] }, null, 2))
    return { groupPlus: [] }
  }
  const dataRaw = fs.readFileSync(dbPath, "utf8").trim()
  if (!dataRaw) {
    fs.writeFileSync(dbPath, JSON.stringify({ groupPlus: [] }, null, 2))
    return { groupPlus: [] }
  }
  
  const parsed = JSON.parse(dataRaw)
  
  if (parsed.premiumUser && !parsed.groupPlus) {
    parsed.groupPlus = parsed.premiumUser
    delete parsed.premiumUser
    fs.writeFileSync(dbPath, JSON.stringify(parsed, null, 2))
  }
  
  return parsed
}

function writeDB(data) {
  fs.writeFileSync(dbPath, JSON.stringify(data, null, 2))
  return true
}

// ==========================================
// MAIN GROUP PLUS FEATURE HANDLER
// ==========================================
async function handleGroupPlusFeatures(sock, msg, from, senderJid, cmd, args, localReply, ctx, helpers = {}) {
  const isGroup = from.endsWith("@g.us")
  const userText = (msg.message.conversation || msg.message.extendedTextMessage?.text || "").trim()

  await checkAndClearExpiredGroupPlus(sock)

  if (!global.buyGroupPlusSession) {
    global.buyGroupPlusSession = {}
  }

  const keyAlt = msg.key?.remoteJidAlt || msg.key?.participantAlt
  if (keyAlt && keyAlt.endsWith('@s.whatsapp.net')) ctx.senderJid = keyAlt

  const pureSenderNumber = ctx.senderJid.replace("@s.whatsapp.net", "").split(':')[0]
  const isOwnerBot = ctx.senderJid === OWNER_NUMBER || pureSenderNumber === OWNER_NUMBER.split('@')[0]

  let cleanCmd = cmd.includes('\n') ? cmd.split('\n')[0].trim() : cmd;
  let cleanArgs = args;
  if (cmd.includes('\n')) {
    cleanArgs = userText.substring(userText.indexOf('\n')).trim();
  }

  const pureUserNumber = senderJid.split('@')[0].split(':')[0]

  // ==========================================
  // INTERCEPTOR SESI .buygroupplus (KETAT)
  // ==========================================
  const activeSessionUser = Object.keys(global.buyGroupPlusSession).find(
    (user) => global.buyGroupPlusSession[user].groupId === from
  )

  if (activeSessionUser && isGroup) {
    if (pureUserNumber !== activeSessionUser && !isOwnerBot) {
      return false 
    }
    
    if (!ctx.isAdmin && !isOwnerBot) {
      delete global.buyGroupPlusSession[pureUserNumber]
      return false
    }

    const sessionData = global.buyGroupPlusSession[pureUserNumber]
    const userReply = userText.toLowerCase().trim()

    if (userReply === 'batal') {  
      delete global.buyGroupPlusSession[pureUserNumber]  
      localReply("Pembelian Group Plus telah dibatalkan.")  
      return true  
    }  

    if (sessionData.step === 'tahap1') {
      if(!ctx.isAdmin) return
      if (['ya', 'y', 'iya'].includes(userReply)) {  
        global.buyGroupPlusSession[pureUserNumber].step = 'tahap2'  
        localReply(  
          "Kami akan menghubungi tim Arisa untuk menyiapkan pembelian. Harap siapkan uang senilai *Rp 8.000,00* untuk mengaktifkan status Group Plus pada grup ini.\n\n" +  
          "> Ketik: *ya* (untuk menyetujui & kirim request ke owner)\n" +  
          "> Ketik: *batal* (untuk membatalkan)"
        )  
        return true  
      }  
        
      localReply("Pilihan tidak valid. Silakan ketik *ya* untuk lanjut atau *batal* untuk membatalkan.")  
      return true  
    }  

    if (sessionData.step === 'tahap2') {
      if(!ctx.isAdmin) return
      if (['ya', 'y', 'iya'].includes(userReply)) {        
        const targetGroup = sessionData.groupId
        delete global.buyGroupPlusSession[pureUserNumber]  
          
        if (helpers.reactWait) await helpers.reactWait()  
        if (helpers.reactCustom) await helpers.reactCustom("📪")
        
        await delay(700)  
        if (helpers.reactCustom) await helpers.reactCustom("📭")
        
        await delay(700)  
          
        const teksKeOwner = `📢 *REQUEST UPGRADE GROUP PLUS BARU!*\n📱 Pemohon: @${pureUserNumber}\n🆔 Group ID: ${targetGroup}\n\nKetik jika lunas:`  
        await sock.sendMessage("120363410903887435@g.us", { text: teksKeOwner , ...helpers.defaultContextInfo()})  
        
        await localReply(`.addgroupplus ${targetGroup}`, "120363410903887435@g.us")
          
        if (helpers.reactCustom) await helpers.reactCustom("📬")  
        await delay(1000)  
        if (helpers.reactCustom) await helpers.reactCustom("📫")  
        await delay(700)  
          
        localReply("Permintaan Upgrade Group Plus berhasil dikirimkan ke Owner!")  
        return true  
      }  
        
      localReply("Pilihan tidak valid. Silakan ketik *ya* untuk mengirim ke owner atau *batal* untuk membatalkan.")  
      return true  
    }
  }

  // 1. COMMAND OWNER ACC GROUP PLUS (.addgroupplus <jg.us>)
  if (cleanCmd === 'addgroupplus') {
    if (!isOwnerBot) return false
    
    let targetTarget = cleanArgs.trim()
    if (!targetTarget) {
      targetTarget = from
    }

    if (!targetTarget.endsWith('@g.us')) {  
      return localReply("ID Grup tidak valid. Format harus berakhiran @g.us")
    }  

    if (helpers.reactWait) await helpers.reactWait()  
    module.exports.addGroupPlus(targetTarget, 30)  

    if (helpers.reactSuccess) await helpers.reactSuccess()  
    localReply(  
      `*SUKSES MENGAKTIFKAN GROUP PLUS MANUAL!*\n\n` +  
      `- ID Group: ${targetTarget}\n` +  
      `- Durasi Aktif: 1 Bulan (30 Hari)\n\n` +  
      `Status Group Plus sukses disimpan di groupPlus.json.`  
    )  
    
    if (from !== targetTarget) {
      await sock.sendMessage(targetTarget, {
        text: `🎉 *Grup ini berhasil ditingkatkan menjadi Group Plus!* 🎉\n\nSekarang semua member di grup ini bebas menggunakan fitur khusus Group Plus secara maksimal.\n- Durasi Aktif: 1 Bulan (30 Hari)`,
        ...helpers.defaultContextInfo()
      })
    }
    return true
  }
  
  if (!global.buyGroupPlusCooldown) {
    global.buyGroupPlusCooldown = {};
  }
  
  // 2. COMMAND USER BUY GROUP PLUS (.buygroupplus)
  if (cleanCmd === 'buygroupplus') {
    if (helpers.requireGroup) {
      const isGroupValid = await helpers.requireGroup()
      if (!isGroupValid) return true
    }
    
    if (!ctx.isAdmin) {
      return localReply("Akses ditolak. Hanya *Admin Grup* yang dapat melakukan pembelian Group Plus.")
    }

    // --- FITUR COOLDOWN 5 MENIT ---
    const now = Date.now();
    const cooldownTime = 5 * 60 * 1000; // 5 menit

    if (global.buyGroupPlusCooldown[pureUserNumber]) {
      const lastUsed = global.buyGroupPlusCooldown[pureUserNumber];
      const remaining = cooldownTime - (now - lastUsed);

      if (remaining > 0) {
        const minutes = Math.ceil(remaining / 60000);
        localReply(`*Tunggu sebentar!*\n\nAnda baru saja mengirimkan request. Mohon tunggu *${minutes} menit* lagi sebelum mencoba mengetik *.buygroupplus* kembali.`);
        return true;
      }
    }
    // ------------------------------

    const isAlreadyGroupPlus = module.exports.isGroupPlus(from)  
    if (isAlreadyGroupPlus) {  
      if (helpers.reactSuccess) await helpers.reactSuccess()  
      localReply(`*Akses Ditolak!*\n\nGroup ini sudah berstatus sebagai *Group Plus*. Tidak perlu melakukan request lagi.`)  
      return true  
    }  

    // Simpan waktu penggunaan terakhir
    global.buyGroupPlusCooldown[pureUserNumber] = now;

    global.buyGroupPlusSession[pureUserNumber] = {
      step: 'tahap1',
      groupId: from
    }  

    const captionGroupPlus = `*FITUR GROUP PLUS ARISA BOT*\n\n` +
      `Tingkatkan kualitas grup kamu dengan mengaktifkan status Group Plus! Berikut adalah keuntungan yang didapatkan untuk satu grup ini:\n` +  
      `- Membuka akses bebas ke command khusus Group Plus yang sebelumnya dikunci.\n` +  
      `- Lencana Group Plus\n\n` +  
      `Apakah anda ingin melanjutkan pembelian Group Plus untuk grup ini?\n\n` +  
      `> Ketik: *ya* (untuk lanjut)\n` +  
      `> Ketik: *batal* (untuk membatalkan)`  

    const urlGambarGroupPlus = "https://cdn.pixabay.com/photo/2016/11/23/13/40/iphone-1852901_1280.jpg"  

    await sock.sendMessage(from, {  
      image: { url: urlGambarGroupPlus },  
      caption: captionGroupPlus  
    }, { quoted: msg })  

    return true
  }
  
  return false
}

module.exports = {
  handleGroupPlusFeatures,
  checkAndClearExpiredGroupPlus,

  isGroupPlus: (groupId) => {
    const db = readDB()
    const group = db.groupPlus.find(g => g.groupId === groupId)

    if (!group) return false  
    const now = Date.now()  
    const expiryTime = group.expiredAt  
    if (now > expiryTime) {  
      return false  
    }  
      
    return true
  },

  addGroupPlus: (groupId, durationDays = 30) => {
    const db = readDB()
    const groupIndex = db.groupPlus.findIndex(g => g.groupId === groupId)

    const now = Date.now()  
    const expiredAt = now + (durationDays * 24 * 60 * 60 * 1000)  
    const groupPlusData = {  
      groupId: groupId,  
      purchaseDate: new Date(now).toISOString().split('T')[0],  
      expiryDate: new Date(expiredAt).toISOString().split('T')[0],  
      expiredAt: expiredAt  
    }  
      
    if (groupIndex === -1) {  
      db.groupPlus.push(groupPlusData)  
    } else {  
      db.groupPlus[groupIndex] = groupPlusData  
    }  
      
    return writeDB(db)
  }
}
