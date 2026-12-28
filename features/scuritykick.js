const config = require("../config")
const antiraidDb = require("../plugin/antiRaid") // Sesuai nama file database antiraid milikmu

const cache = {}
const cooldown = {}

// Fungsi utility pembantu untuk menjeda waktu (delay) secara asynchronous
const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

module.exports = async (sock, update) => {
  const { id, action, participants, author } = update

  // 1. Cek validitas data dan status aktif antiRaid dari database json
  if (!id || !author || !antiraidDb.isAntiRaidOn(id)) return

  console.log(`[SECURITY] Event: ${action} | Group: ${id} | Author: ${author} | Total: ${participants?.length}`)

  const targetBotNumber = config.botNumber ? config.botNumber.replace(/\D/g, "") : ""
  const targetBotLid = config.botLid ? config.botLid.replace(/\D/g, "") : ""

  // =========================================================================
  // KONDISI A: HANDLING PERISTIWA BOT DI-DEMOTE (FITUR BARU)
  // =========================================================================
  if (action === "demote") {
    // Periksa apakah target yang jabatannya dicopot adalah bot ini sendiri
    const botTerkenaDemote = participants.some(p => {
      const jidNum = p.id.split("@")[0]
      return jidNum === targetBotNumber || jidNum === targetBotLid
    })

    // Jika beneran bot yang didemote, dan pelakunya bukan si bot itu sendiri
    if (botTerkenaDemote && !author.includes(targetBotNumber) && !author.includes(targetBotLid)) {
      console.log(`🚨 [ANTI-RAID TRIGGERED] Bot didemote di grup ${id} oleh ${author}! Menghubungi admin...`)
      
      const metadata = await sock.groupMetadata(id).catch(() => null)
      if (!metadata) return

      const namaGrup = metadata.subject || "Grup Chat"
      const pelakuClean = author.split("@")[0]

      // Kirim pesan alarm bahaya darurat ke internal grup chat
      const teksGrup = `🚨 *PEMBERITAHUAN ANTI-RAID!*\n\n` +
                       `Jabatan Bot baru saja dicopot (*demote*) oleh @${pelakuClean}.\n` +
                       `Tindakan ini dicurigai sebagai indikasi awal *Kudeta/Raid Grup*. Seluruh admin harap waspada!`
      
      await sock.sendMessage(id, { text: teksGrup, mentions: [author] })

      // Japri satu-per-satu semua admin yang terdata di metadata grup
      const admins = metadata.participants.filter(p => p.admin || p.isSuperAdmin)
      const teksPrivateAlert = `🚨 *ALARM DARURAT ANTI-RAID* 🚨\n\n` +
                               `Halo Admin, terdeteksi indikasi kudeta pada grup:\n` +
                               `👥 *Grup:* ${namaGrup}\n` +
                               `👤 *Pelaku:* @${pelakuClean}\n\n` +
                               `Pelaku baru saja mencopot jabatan Admin milik Bot. Mohon segera amankan grup sebelum terjadi mass-kick!`

      for (const admin of admins) {
        // Jangan mengirim pesan ke bot sendiri ataupun ke si biang kerok kudeta
        if (admin.id.includes(targetBotNumber) || admin.id.includes(targetBotLid) || admin.id === author) continue
        
        try {
          console.log(`[ANTI-RAID] Memulai proses alert beruntun ke admin: ${admin.id}`)
          await sock.sendMessage(admin.id, { text: "-----------------INFORMATION-----------------" })
          await sock.sendMessage(admin.id, { text: teksPrivateAlert, mentions: [author] })
          // 1. Kirim pesan perhatian/daring sebanyak 10 kali terlebih dahulu dengan jeda 1.5 detik
          for (let i = 0; i < 10; i++) {
            await sock.sendMessage(admin.id, { text: "⚠️ Mohon admin untuk segera daring (online)!" })
            await sleep(1500) 
          }

          // 2. Jeda singkat sebelum mengirimkan ringkasan detail alarm darurat
          await sleep(1000)

          // 3. Kirim pesan detail alarm darurat sebagai penutup alur
          await sock.sendMessage(admin.id, { text: teksPrivateAlert, mentions: [author] })
          
          for (let i = 0; i < 5; i++) {
            await sock.sendMessage(admin.id, { text: "⚠️ Mohon admin untuk segera daring (online)!" })
            await sleep(1500) 
          }
          console.log(`[ANTI-RAID] Seluruh rangkaian alert sukses dikirim ke admin: ${admin.id}`)
          
        } catch (err) {
          console.error(`[ANTI-RAID] Gagal mengirim rangkaian alert ke admin ${admin.id}:`, err.message)
        }
      }
    }
    return // Selesai memproses event demote
  }

  // =========================================================================
  // KONDISI B: HANDLING MASS KICK / REMOVE MEMBER (FITUR ASLI)
  // =========================================================================
  if (action !== "remove") return

  const metadata = await sock.groupMetadata(id).catch(() => null)
  if (!metadata) return

  const bot = metadata.participants.find(p => {
    const jidNum = p.id.split("@")[0]
    return jidNum === targetBotNumber || jidNum === targetBotLid
  })

  if (!bot || !bot.admin) return

  // Jika si penendang anggota grup adalah bot itu sendiri, abaikan proteksi
  if (author.includes(targetBotNumber) || author.includes(targetBotLid)) return

  if (!cache[id]) cache[id] = []

  const now = Date.now()
  cache[id].push({ time: now, author, participants })
  cache[id] = cache[id].filter(x => now - x.time < 60000)

  const totalKick = cache[id]
    .filter(x => x.author === author)
    .reduce((a, b) => a + b.participants.length, 0)

  console.log(`[SECURITY] Pelaku: ${author} -> Total Kick: ${totalKick}/3`)

  if (totalKick < 3 || cooldown[id]) return

  cooldown[id] = true
  console.log("🚨 [SECURITY TRIGGERED] EXECUTING PROTECTION...");

  // PERBAIKAN STRATEGI: Hanya copot jabatan si pelaku kudeta (author) saja. 
  // Jika mendemote seluruh admin grup, bot justru memperparah keadaan grup yang diserang.
  try {
    await sock.groupParticipantsUpdate(id, [author], "demote")
    console.log(`[SECURITY] DEMOTE PELAKU SUCCESS: ${author}`)
  } catch (e) {
    console.error(`[SECURITY] DEMOTE PELAKU FAILED: ${author}`, e.message)
  }

  const kickedParticipants = cache[id]
    .filter(x => x.author === author)
    .flatMap(x => x.participants)

  const uniqueUsers = []
  
  for (const p of kickedParticipants) {
    let targetJid = p.id
    
    if (targetJid.endsWith("@lid")) {
      const number = p.phoneNumber || p.id.split("@")[0]
      if (number && !number.includes("_")) {
        targetJid = `${number.replace(/\D/g, "")}@s.whatsapp.net`
      }
    }
    
    if (targetJid && !targetJid.endsWith("@lid") && !uniqueUsers.includes(targetJid)) {
      uniqueUsers.push(targetJid)
    }
  }

  let inviteText = ""

  if (uniqueUsers.length > 0) {
    console.log(`[SECURITY] Mencoba memasukkan ${uniqueUsers.length} member sekaligus...`)
    try {
      await sock.groupParticipantsUpdate(id, uniqueUsers, "add")
      console.log("[SECURITY] Perintah ADD massal selesai dikirim.")
    } catch (e) {
      console.error("[SECURITY] Gagal dalam proses ADD massal:", e.message)
    }

    try {
      const inviteCode = await sock.groupInviteCode(id)
      inviteText = `\n\n⚠️ Jika ada member yang belum masuk otomatis (karena pembatasan privasi WhatsApp), silakan masuk kembali melalui link berikut:\nhttps://chat.whatsapp.com/${inviteCode}`
    } catch (err) {
      console.error("[SECURITY] FAIL GENERATE LINK:", err.message)
    }
  }

  await sock.sendMessage(id, {
    text: `🚨 *SECURITY ACTIVE!*\n\nTerdeteksi adanya tindakan mass-kick oleh salah satu pengurus. Bot telah mencopot jabatan admin pelaku dan mencoba mengundang kembali anggota yang dikeluarkan secara massal.${inviteText}`
  })

  cache[id] = []

  setTimeout(() => {
    delete cooldown[id]
    console.log(`[SECURITY] Cooldown expired for: ${id}`)
  }, 60000)
}
