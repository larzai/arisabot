const fs = require('fs')
const path = require('path') 
const axios = require("axios")
const config = require("../config")

async function interactionFeatures(sock, msg, from, rawSenderJid, cmd, args, localReply, ctx, helpers = {}) {
  
  const textRaw = ctx?.textRaw || msg.body || msg.text || ""
  const botJid = ctx?.botJid || sock.user.id
  const metadata = ctx?.metadata || {}

  if (!textRaw) return false

  const pesan = textRaw.toLowerCase().trim()
  const msgType = Object.keys(msg.message || {})[0]
  const messageContent = msg.message?.[msgType]
  const contextInfo = messageContent?.contextInfo || msg.message?.extendedTextMessage?.contextInfo

  const configLid = config.botLid || ""
  const cleanBotNumber = botJid?.replace(/\D/g, "") || ""
  const fullBotJid = cleanBotNumber + "@s.whatsapp.net"
  
  const myOwnJid = sock.user?.id ? sock.user.id.split(':')[0] + '@s.whatsapp.net' : ''
  const myOwnLid = sock.user?.lid || ''
  let botLidId = ""

  const participants = metadata?.participants || []
  const botParticipant = participants.find(
    p => p.phoneNumber?.includes(cleanBotNumber) || p.id?.includes(cleanBotNumber)
  )

  if (botParticipant) {
    botLidId = botParticipant.id
  }

  let userDidInteractiveContact = false
  let quotedParticipant = contextInfo?.participant || ""

  if (contextInfo) {
    const mentions = contextInfo.mentionedJid || []

    const isReplyToBot =
      (configLid && quotedParticipant === configLid) ||
      (myOwnLid && quotedParticipant === myOwnLid) || 
      (myOwnJid && quotedParticipant.includes(myOwnJid.split('@')[0])) ||
      (botLidId && quotedParticipant === botLidId) ||
      quotedParticipant.includes(cleanBotNumber) ||
      quotedParticipant === botJid ||
      quotedParticipant === fullBotJid

    const isMentioningBot = mentions.some(
      jid => 
        (configLid && jid === configLid) ||
        jid.includes(cleanBotNumber) || 
        (botLidId && jid === botLidId) || 
        jid === botJid || 
        jid === fullBotJid ||
        (myOwnLid && jid === myOwnLid)
    )

    userDidInteractiveContact = isReplyToBot || isMentioningBot
  }
  
  const kataKunciAudio = ["finally", "akhirnya", "selesai juga"]
  const cocokAudio = kataKunciAudio.some(kata => {
     const regex = new RegExp(`(^|\\s)${kata}(\\s|$)`, "i")
     return regex.test(pesan)
  })
  
  if (cocokAudio) {
    try {
      await sock.sendMessage(
        from,
        {
          audio: fs.readFileSync(path.join(__dirname, "../assets/winner.mp3")),
          mimetype: "audio/mp4",
          ptt: false 
        },
        {
          quoted: msg
        }
      )
      return true
    } catch (err) {
      console.error("Gagal mengirim audio interaction:", err)
    }
  }

  // =========================================================================
  // CONFIG: DAFTAR INTERAKSI STIKER (TINGGAL TAMBAH DI SINI)
  // =========================================================================
  const daftarStiker = [
    {
      // Cocok jika pesan murni sama persis dengan text di bawah
      cek: () => pesan === "1500", 
      opsi: ["1.webp"]
    },
    {
      // Cocok jika bot di-reply DAN teks diawali dingo/dongo
      cek: () => userDidInteractiveContact && [
        "dingo botnya", 
        "dongo botnya", 
        "botnya dongo", 
        "bot dongo", 
        "bego", 
        "bego botnya", 
        "botnya bego", 
        "bot bego", 
        "bot dongo", 
        "goblok", 
        "bot goblok", 
        "botnya goblok", 
        "goblok botnya", 
        "tolol", 
        "bot tolol", 
        "botnya plenger",
        "bot anj",
        "bot anjeng",
        "bot anjing",
        "bot anjing",
        "anjing",
        "bot bangsat",
        "bot bgst",
        "bot idiot",
        "idiot botnya",
        "bot anjg"
      ].some(keyword => pesan.startsWith(keyword)), 
      opsi: ["2.webp", "3.webp", "4.webp"]
    }
    /* KALAU MAU NAMBAH BARU TINGGAL COPAS FORMAT INI:
    ,{
      cek: () => pesan === "wkwk" && userDidInteractiveContact,
      opsi: ["stiker_lucu1.webp", "stiker_lucu2.webp"]
    }
    */
  ]

  // Jalankan Engine Pengecek Stiker Otomatis
  const stikerCocok = daftarStiker.find(item => item.cek())
  if (stikerCocok) {
    try {
      const stikerTerpilih = stikerCocok.opsi[Math.floor(Math.random() * stikerCocok.opsi.length)]
      const pathSticker = path.join(__dirname, `../assets/sticker/${stikerTerpilih}`)

      if (fs.existsSync(pathSticker)) {
        await sock.sendMessage(from, { sticker: fs.readFileSync(pathSticker) }, { quoted: msg })
        return true
      }
    } catch (err) {
      console.error("Gagal mengirim stiker interaksi:", err.message)
    }
  }
  // =========================================================================

  const daftarInteraksi = [
    {
      pemicu: ["halo", "hai", "hei", "hello", "hi", "helo"],
      needReply: true, 
      jawaban: [
        "Halo juga! Ada yang bisa dibantu?",
        "Hai kamu! Ngetik apa nih?",
        "Hello! Salam kenal ya."
      ]
    },
    {
      pemicu: ["assalamualaikum", "assalamu'alaikum", "assalomualaykum", "assalamualoykum", "samlekom", "wassalamualaykum", "wassalamu'alaykum", "wassalamu'alaikum", "wassalamualaikum"],
      needReply: false,
      jawaban: [
        "Wa'alaykumsalam!",
        `Wa'alaykumsalam ${ctx.pushName}!`
      ]
    }
  ]

  const interaksi = daftarInteraksi.find(({ pemicu }) =>
    pemicu.some(kata => {
      const regex = new RegExp(`(^|\\s)${kata}(\\s|$)`, "i")
      return regex.test(pesan)
    })
  )

  if (interaksi) {
    if (interaksi.needReply && !userDidInteractiveContact) {
      return false
    }

    const jawaban = interaksi.jawaban[Math.floor(Math.random() * interaksi.jawaban.length)]
    await localReply(jawaban)
    return true
  }

  return false
}

module.exports = { interactionFeatures }
