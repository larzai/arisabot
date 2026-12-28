const fs = require('fs')
const path = require('path') 
const {
  getUrlInfo,
  prepareWAMessageMedia
} = require("@whiskeysockets/baileys")
const config = require("../config")
const welcomeDb = require("../plugin/grupwellcome")
const antiToxicDb = require("../plugin/antiToxic")
const antiRaidDb = require("../plugin/antiRaid")
const antiLinkDb = require("../plugin/antiLink")
const adminOnlyDb = require("../plugin/adminOnly")
const groupManagementDb = require("../plugin/groupManagement")

const limitManager = require('../plugin/limit.js')
const { handleProFeatures, getCloudAccount } = require('../features/pro')

const { interactionFeatures } = require("../features/interaction")
const { handleMenuFeature } = require('./menu')
const { handleOwnerTools } = require('./menuOwner')
const { handleHelpFeature } = require('../features/helps.js')

const premiumDb = require("../plugin/premium")
const { handlePremiumFeatures } = premiumDb

const groupPlusDb = require("../plugin/groupPlus")
const { handleGroupPlusFeatures } = groupPlusDb

const proDbPath = path.join(__dirname, "../database/pro.json")
const allUserDbPath = path.join(__dirname, "../database/userAll.json")

const getText = (msg) =>
  msg.message?.conversation ||
  msg.message?.extendedTextMessage?.text ||
  msg.message?.imageMessage?.caption ||
  msg.message?.videoMessage?.caption ||
  msg.message?.documentMessage?.caption ||
  msg.message?.audioMessage?.caption ||
  ""

const toJid = (text = "") => {
  const num = text.replace(/\D/g, "")
  if (!num) return null
  return num + "@s.whatsapp.net"
}

module.exports = async (sock, msg) => {
  const textRaw = getText(msg)
  if (!textRaw) return
  
  try {
    await sock.readMessages([msg.key])
  } catch (err) {
    console.error("Gagal auto-read:", err)
  }
  
  const from = msg.key.remoteJid
  const isGroup = from.endsWith("@g.us")
  const isPrivate = from.endsWith("@lid")
  const isChannel = from.endsWith("@newsletter")
  
  const pushName = msg.pushName
  
  const senderLid = 
    msg.key.participant || 
    msg.key.remoteJid || 
    msg.key.participantAlt || 
    from;
    
  const senderJid = 
    msg.key.participantAlt || 
    msg.key.participant || 
    msg.key.remoteJidAlt || 
    from;
  
  const cleanSenderJid = senderJid.split("@")[0]
  
  const botJid = config.botNumber
  const ownerJid = config.ownerNumber
  
  const isOwnerBot = senderJid === config.ownerNumber
  
  let metadata = null
  let isBotAdmin = false
  let isAdmin = false

  if (isGroup) {
    metadata = await sock.groupMetadata(from).catch(() => null)
    console.log("GROUP METADATA:", JSON.stringify(metadata, null, 2))
    const participants = metadata?.participants || []

    isBotAdmin = participants.some(
      (p) => p.admin && p.phoneNumber === botJid
    )

    isAdmin = participants.some(
      (p) => p.admin && p.phoneNumber === senderJid
    )
  }

  const prefixes = ["/", ".", "$", "!"]
  const prefix = prefixes.find((p) => textRaw.startsWith(p))
  const isPrefix = !!prefix
  
  const text = isPrefix ? textRaw.slice(prefix.length).trim() : textRaw.trim()
  const cmd = isPrefix ? text.split(' ')[0].toLowerCase() : ''
  const args = isPrefix ? text.slice(text.split(' ')[0].length).trim() : textRaw.trim()
  const arg = args.split(/\s+/);
  
  const target =
    msg.message?.extendedTextMessage?.contextInfo?.mentionedJid?.[0] ||
    toJid(args)
  
  const ctx = {
    sock,
    msg,
    from,
    textRaw,
    isGroup,
    isPrivate,
    isChannel,
    pushName,
    senderJid,
    senderLid,
    cleanSenderJid,
    botJid,
    ownerJid,
    metadata,
    isBotAdmin,
    isAdmin,
    args,
    arg,
    target
  }
  
  const localReply = async (textMessage, targetNumber = from) => {
    const messagePayload = {
      text: String(textMessage), 
      ...helpers.defaultContextInfo()
    }
    
    try {
      return await sock.sendMessage(targetNumber, messagePayload, { quoted: msg })
    } catch (err) {
      console.error("Gagal mengirim localReply:", err.message)
      return false
    }
  }
  
  const requireGroup = async () => {
    if (!ctx.isGroup) {
      if (helpers.reactError) await helpers.reactError()
      localReply("Perintah ini hanya dapat digunakan di dalam grup.")
      return false
    }
    return true
  }
  
  const requirePrivate = async () => {
    if (!ctx.isPrivate) {
      if (helpers.reactError) await helpers.reactError()
      localReply("Perintah ini hanya dapat digunakan di Chat Pribadi.")
      return false
    }
    return true
  }
  
  const requireBotAdmin = async () => {
    if (!ctx.isBotAdmin) {
      if (helpers.reactError) await helpers.reactError()
      localReply("Bot bukan admin.")
      return false
    }
    return true
  }
  
  const requireAdmin = async () => {
    if (!ctx.isAdmin) {
      if (helpers.reactError) await helpers.reactError()
      localReply("Perintah ini hanya bisa digunakan admin grup.")
      return false
    }
    return true
  }
  
  const requireGroupPlus = async () => {
    if (!ctx.isGroup) {
      if (helpers.reactError) await helpers.reactError()
      localReply("Perintah ini hanya bisa digunakan di dalam grup.")
      return false
    }
    
    if (!helpers.isGroupPlus) {
      if (helpers.reactError) await helpers.reactError()
      localReply("Perintah ini hanya bisa digunakan pada *Group Plus*.\nYuk upgrade grupmu ke *Group Plus*.")
      return false
    }
    return true
  }
  
  const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
  
  const now = Date.now();
  const baseOptions = { timeZone: 'Asia/Jakarta' };
  const optionFull = {
    ...baseOptions,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  };
  const timeFull = new Date(now).toLocaleString('id-ID', optionFull);
  
  const optionDate = {
    ...baseOptions,
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  };
  
  const dateNow = new Date(now).toLocaleDateString('id-ID', optionDate);
  
  const optionTime = {
    ...baseOptions,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  };
  const timeNow = new Date(now).toLocaleTimeString('id-ID', optionTime);
  
  // Pro Check
  let isProUser = false
  try {
    if (fs.existsSync(proDbPath)) {
      const dbContent = JSON.parse(fs.readFileSync(proDbPath, 'utf8') || '{"proUser":[]}')
      
      const kandidatJid = [
        senderJid,
        msg.key?.participantAlt,
        msg.key?.remoteJidAlt,
        from
      ]
      
      const jidAsliWA = kandidatJid.find(j => typeof j === 'string' && j.endsWith('@s.whatsapp.net'))
      
      if (jidAsliWA) {
        const cleanRealJid = jidAsliWA.split(':')[0] + '@s.whatsapp.net'
        
        isProUser = dbContent.proUser.some(u => {
          const cleanDbJid = (u.phoneNumber || "").split(':')[0] + '@s.whatsapp.net'
          return cleanDbJid === cleanRealJid
        })
      }
    }
  } catch (err) {
    console.error("Gagal membaca database pro di message.js:", err)
  }
  
  // Premium Check
  let isPremiumUser = false
  const kandidatJid = [senderJid, msg.key?.participantAlt, msg.key?.remoteJidAlt, from]
  const jidAsliWA = kandidatJid.find(j => typeof j === 'string' && j.endsWith('@s.whatsapp.net'))
  
  try {
    if (jidAsliWA) {
      isPremiumUser = premiumDb.isPremiumUser(jidAsliWA) 
    }
  } catch (err) {
    console.error("Gagal mengecek status premium via premiumDb:", err)
  }
  
  // GroupPlus Cek (Diberi proteksi mase biar ga crash pas di private chat)
  let isGroupPlus = false
  try {
    if (isGroup && metadata && metadata.id) {
      isGroupPlus = groupPlusDb.isGroupPlus(metadata.id) 
    }
  } catch (err) {
    console.error("Gagal mengecek status GroupPlus via groupPlusDb:", err)
  }
  
  const cekLimitData = async () => {
    const limitData = await helpers.getLimitInfo()
    let textLimitTampil = ""
    
    if (limitData.remainingLimit === Infinity) {
      textLimitTampil = "Unlimited"
    } else {
      const batasMaxTier = isPremiumUser ? 500 : 50
      textLimitTampil = `${limitData.remainingLimit} / ${batasMaxTier}`
    }
    return textLimitTampil
  }
  
  const statusGroup = async () => {
    
  }
  
  const helpers = {
    requireGroup,
    requirePrivate,
    requireBotAdmin,
    requireAdmin,
    requireGroupPlus,
    isProUser: isProUser,
    isPremiumUser: isPremiumUser,
    isGroupPlus: isGroupPlus,
    cekLimitData,
    
    getLimitInfo: () => {
      return limitManager.syncAndGetLimit(senderJid, isPremiumUser)
    },
    
    consumeLimit: (cost = 1) => {
      return limitManager.consumeLimit(senderJid, isPremiumUser, cost)
    },
    
    reactWait: async () => {
      const emoji = isProUser ? "🚀" : "⏳"
      return await sock.sendMessage(from, { react: { text: emoji, key: msg.key } })
    },
    
    reactError: async () => {
      const emoji = isProUser ? "🫯" : "❌"
      return await sock.sendMessage(from, { react: { text: emoji, key: msg.key } })
    },
    
    reactSuccess: async () => {
      const emoji = isProUser ? "🎉" : "✅"
      return await sock.sendMessage(from, { react: { text: emoji, key: msg.key } })
    },
    reactCustom: async (emoji) => { await sock.sendMessage(from, { react: { text: emoji, key: msg.key } })},
    reply: localReply,
    
    defaultContextInfo: () => {
      return {
        contextInfo: {
          forwardedNewsletterMessageInfo: {
            newsletterJid: "120363423678823456@newsletter",
            newsletterName: ctx?.isGroup 
              ? (isGroupPlus ? "====> Group Plus+ <====" : "Status Chat: Group") 
              : "Status Chat: Private",
            serverMessageId: 105
          },
          forwardingScore: 999,
          isForwarded: true,
          quotedMessage: {}
        }
      }
    },
    
    toJid,
    sock,
    from,
    msg,
    metadata,
    botJid,
    delay,
    timeFull,
    dateNow,
    timeNow
  }
  
  
  // Group Management
  const handledGroupMgmt = await groupManagementDb.handleGroupManagement(sock, msg, from, senderJid, cmd, args, localReply, ctx, helpers)
  if (handledGroupMgmt) return
  
  // Only Admin
  if (isGroup) {
    const cekAdminOnly = adminOnlyDb.isOnlyAdminOn(from);
    if (!isOwnerBot) {
      if (cekAdminOnly && !isAdmin) {
        return
      }
    }
  }
  
  // Interaction Features
  const interactionMessage = await interactionFeatures(sock, msg, from, senderJid, cmd, args, localReply, ctx, helpers)
  if (interactionMessage) return
  
  // Proses Pro
  const terprosesPro = await handleProFeatures(sock, msg, from, senderJid, cmd, args, localReply, ctx, helpers)
  if (terprosesPro) return
  
  // Proses Premium
  const handledPrem = await handlePremiumFeatures(sock, msg, from, senderJid, cmd, args, localReply, ctx, helpers)
  if (handledPrem) return
  
  // Proses Group Plus
  const handledPlus = await handleGroupPlusFeatures(sock, msg, from, senderJid, cmd, args, localReply, ctx, helpers)
  if (handledPlus) return
  
  // Owner Features
  const onwerTools = await handleOwnerTools(sock, msg, from, senderJid, cmd, args, localReply, ctx, helpers)
  if (onwerTools) return
  
  // Menu Features
  const menuOption = await handleMenuFeature(sock, msg, from, senderJid, cmd, args, localReply, ctx, helpers)
  if (menuOption) return
  
  // Help Features
  const helpFeatures = await handleHelpFeature(sock, msg, from, senderJid, cmd, args, localReply, ctx, helpers)
  if (helpFeatures) return
  
  
  
  
  if (cmd === "hua") {
    localReply(adminOnlyDb.isOnlyAdminOn(from))
  }
  
  if (cmd === 'fiturkhusus') {
    const dataCloud = await getCloudAccount(cleanSenderJid)
    
    if (!dataCloud) {
      return localReply("*Akses Ditolak!*\n\nMaaf, fitur ini khusus untuk pengguna yang sudah terverifikasi...")
    }

    const username = dataCloud.profile.username
    return localReply(`Hai *${username}*, kamu bagaimana akhirnya?`)
  }
  
  if (textRaw.includes("@215118319247422")) {
    localReply("Hai! Ada yang bisa saya bantu? Ketik: .menu untuk mendapatkan fitur dari Arisa!")
  }
  
  // ===== ADMIN ONLY =====
  if (["onlyadmin", "adminonly"].includes(cmd)) {
    if (!(await requireGroup())) return
    if (!(await requireAdmin())) return
    
    if (args === "on") {
      adminOnlyDb.activateOnlyAdmin(from)
      return localReply("Fitur Admin Only berhasil diaktifkan di grup ini, sekarang hanya admin yang dapat menggunakan bot di dalam grup.")
    } else if (args === "off") {
      adminOnlyDb.deactivateOnlyAdmin(from)
      return localReply("Fitur Admin Only berhasil dimatikan, sekarang anggota juga dapat menggunakan bot di dalam grup.")
    } else {
      return localReply("Format salah. Gunakan `.adminonly on` atau `.adminonly off`")
    }
  }
  
  // ===== WELLCOME =====
  if (["welcome", "wellcome"].includes(cmd)) {
    if (!(await requireGroup())) return
    if (!(await requireAdmin())) return
    
    if (args === "on") {
      welcomeDb.activateWelcome(from)
      return localReply("Fitur welcome berhasil diaktifkan di grup ini.")
    } else if (args === "off") {
      welcomeDb.deactivateWelcome(from)
      return localReply("Fitur welcome berhasil dimatikan.")
    } else {
      return localReply("Format salah. Gunakan `.welcome on` atau `.welcome off`")
    }
  }
  
  // ===== ANTI TOXIC =====
  if (["antitoxic", "antitoxic"].includes(cmd)) {
    if (!(await requireGroup())) return
    if (!(await requireAdmin())) return
    
    if (args === "on") {
      antiToxicDb.activateAntiToxic(from)
      return localReply("Fitur Anti-Toxic berhasil diaktifkan di grup ini. Arisa akan menghapus kata kasar.")
    } else if (args === "off") {
      antiToxicDb.deactivateAntiToxic(from)
      return localReply("Fitur Anti-Toxic berhasil dimatikan.")
    } else {
      return localReply("Format salah. Gunakan `.antitoxic on` or `.antitoxic off`")
    }
  }
  
  if (isGroup && antiToxicDb.isAntiToxicOn(from)) {
    if (antiToxicDb.checkToxic(textRaw)) {
      await sock.sendMessage(from, { react: { text: "🤬", key: msg.key } })
      try {
        await sock.sendMessage(from, {
          delete: {
            remoteJid: from,
            fromMe: false,
            id: msg.key.id,
            participant: senderJid
          }
        })
        return
      } catch (err) {
        console.error("Gagal menghapus pesan toxic:", err)
      }
    }
  }
  
  // ===== ANTI Link =====
  if (["antilink", "antiling"].includes(cmd)) {
    if (!(await requireGroup())) return
    if (!(await requireAdmin())) return
    
    if (args === "on") {
      antiLinkDb.activateAntiLink(from)
      return localReply("Fitur Anti-Link berhasil diaktifkan di grup ini. Arisa akan menghapus link yang ada pada grup ini.")
    } else if (args === "off") {
      antiLinkDb.deactivateAntiLink(from)
      return localReply("Fitur Anti-Link berhasil dimatikan.")
    } else {
      return localReply("Format salah. Gunakan `.antilink on` atau `.antilink off`")
    }
  }
  
  if (isGroup && antiLinkDb.isAntiLinkOn(from)) {
    if (antiLinkDb.checkLink(textRaw)) {
      await sock.sendMessage(from, { react: { text: "⚠️", key: msg.key } })
      try {
        await sock.sendMessage(from, {
          delete: {
            remoteJid: from,
            fromMe: false,
            id: msg.key.id,
            participant: senderJid
          }
        })
        return
      } catch (err) {
        console.error("Gagal menghapus pesan toxic:", err)
      }
    }
  }
  
  if (cmd === 'antiraid') {
    if (!(await requireGroupPlus())) return
    if (!(await requireAdmin())) return
    if (!(await requireBotAdmin())) return
    
    const metadata = await sock.groupMetadata(from).catch(() => null)
    if (!metadata) return localReply("Gagal mengambil informasi grup.")
    
    const isGroupAdmin = metadata.participants.find(p => p.id === senderJid)?.admin
    
    const status = args.trim().toLowerCase()
    
    if (status === 'on') {
      if (antiRaidDb.isAntiRaidOn(from)) {
        return localReply("⚠️ Fitur *Anti-Raid* sudah aktif sebelumnya di grup ini.")
      }
      antiRaidDb.activateAntiRaid(from)
      await sock.sendMessage(from, { react: { text: "🛡️", key: msg.key } })
      return localReply("🛡️ *Anti-Raid Berhasil Diaktifkan!*\n\nBot akan memantau ketat tindakan demote pada bot serta membatasi mass-kick di grup ini.")
    } 
    
    else if (status === 'off') {
      if (!antiRaidDb.isAntiRaidOn(from)) {
        return localReply("⚠️ Fitur *Anti-Raid* memang sudah dalam kondisi mati.")
      }
      antiRaidDb.deactivateAntiRaid(from)
      await sock.sendMessage(from, { react: { text: "🔓", key: msg.key } })
      return localReply("🔓 *Anti-Raid Dimatikan!*\n\nSistem proteksi otomatis untuk grup ini dinonaktifkan.")
    } 
    
    else {
      return localReply("Format salah! Gunakan:\n• *.antiraid on* untuk mengaktifkan\n• *.antiraid off* untuk mematikan")
    }
  }
  
  if (cmd === 'debug') {
    if (!isOwnerBot) return localReply("Akses ditolak. Perintah ini hanya untuk Owner bot.")

    try {
      const msgType = Object.keys(msg.message || {})[0]
      const messageContent = msg.message?.[msgType]
      const contextInfo = messageContent?.contextInfo || msg.message?.extendedTextMessage?.contextInfo
      
      const safeReplacer = () => {
        const seen = new WeakSet()
        return (key, value) => {
          const lowKey = key.toLowerCase()
          if (
            lowKey.includes("token") || 
            lowKey.includes("auth") || 
            lowKey.includes("key") || 
            lowKey.includes("secret") || 
            lowKey.includes("password") || 
            lowKey.includes("env") || 
            lowKey.includes("creds") ||
            lowKey.includes("session")
          ) {
            return "[HIDDEN FOR SECURITY]"
          }
          if (value && (value.type === "Buffer" || Buffer.isBuffer(value))) {
            return "[BUFFER DATA REMOVED]"
          }
          if (typeof value === "object" && value !== null) {
            if (seen.has(value)) return "[Circular Reference]"
            seen.add(value)
          }
          if (typeof value === "function") return "[Function]"
          if (typeof value === "bigint") return value.toString()
          return value
        }
      }

      const os = require('os')

      const debugData = {
        waktu_dan_tanggal: {
          timeFull,
          dateNow,
          timeNow,
          process_uptime: process.uptime()
        },
        parameter_pesan: {
          from,
          cmd,
          args,
          ctx: ctx ? { textRaw: ctx.textRaw, botJid: ctx.botJid } : null
        },
        pesan_mentah: {
          textRaw,
          text,
          prefix,
          isPrefix,
          msgType
        },
        pengirim_dan_status_chat: {
          pushName,
          senderJid,
          cleanSenderJid,
          isAdmin,
          isGroup
        },
        data_target_dan_mention: {
          target,
          mentionedJid: contextInfo?.mentionedJid || []
        },
        metadata_bot_runtime: {
          botJid,
          ownerJid,
          isBotAdmin
        },
        context_reply_baileys: {
          adaContextInfo: !!contextInfo,
          quotedParticipant: contextInfo?.participant,
          quotedMessage: contextInfo?.quotedMessage,
          remoteJid_reply: contextInfo?.remoteJid
        },
        metadata_grup: metadata ? {
          id: metadata.id,
          subject: metadata.subject,
          owner: metadata.owner,
          size: metadata.participants?.length || 0,
          desc: metadata.desc,
          participants: metadata.participants?.map(p => ({ id: p.id, admin: p.admin })) || []
        } : "Bukan grup / Gagal load",
        server_hardware_dan_os: {
          platform: os.platform(),
          arch: os.arch(),
          total_memory_bytes: os.totalmem(),
          free_memory_bytes: os.freemem(),
          load_avg: os.loadavg()
        },
        node_process_dan_v8: {
          node_version: process.version,
          pid: process.pid,
          memory_usage_v8: process.memoryUsage()
        }
      }

      let teksHasilDebug = `[ARISA SAFE ADVANCED DEBUG]\n\n\`\`\`json\n${JSON.stringify(debugData, safeReplacer(), 2)}\`\`\``
      return localReply(teksHasilDebug)
    } catch (debugErr) {
      return localReply(`Gagal menjalankan debug: ${debugErr.message}`)
    }
  }
}
