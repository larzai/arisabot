const axios = require('axios')
const crypto = require('crypto')
const path = require('path')
const { downloadContentFromMessage } = require('@whiskeysockets/baileys')

const GITHUB_TOKEN = ""
const REPO_OWNER = "Arisaaaaaaaa"
const REPO_NAME = "any-upload"
const GITHUB_BRANCH = "main"

async function checkFileExistsInGithub(fileName) {
  if (!GITHUB_TOKEN) return false
  try {
    const url = `https://api.github.com/repos/${REPO_OWNER}/${REPO_NAME}/contents/${fileName}`
    const response = await axios.get(url, {
      headers: { Authorization: `token ${GITHUB_TOKEN}`, Accept: 'application/vnd.github.v3+json' }
    })
    return response.status === 200
  } catch (err) {
    if (err.response && err.response.status === 404) {
      return false
    }
    return false
  }
}

async function downloadMediaBuffer(mediaMessage, mediaType) {
  try {
    const stream = await downloadContentFromMessage(mediaMessage, mediaType)
    let buffer = Buffer.from([])
    for await (const chunk of stream) {
      buffer = Buffer.concat([buffer, chunk])
    }
    return buffer
  } catch (e) {
    console.error("[DOWNLOAD ERROR DETAIL]:", e)
    return null
  }
}

async function handleHostingFeature(sock, msg, from, senderJid, cmd, args, localReply, ctx, helpers = {}) {
  const m = msg.message
  const quoted = m?.extendedTextMessage?.contextInfo?.quotedMessage

  const targetMsg = 
    m?.documentMessage || 
    m?.imageMessage || 
    m?.videoMessage || 
    m?.audioMessage || 
    m?.stickerMessage ||
    quoted?.documentMessage || 
    quoted?.imageMessage || 
    quoted?.videoMessage || 
    quoted?.audioMessage || 
    quoted?.stickerMessage

  const captionText = 
    m?.documentMessage?.caption ||
    m?.imageMessage?.caption ||
    m?.videoMessage?.caption ||
    m?.conversation ||
    m?.extendedTextMessage?.text ||
    quoted?.documentMessage?.caption ||
    quoted?.imageMessage?.caption ||
    quoted?.videoMessage?.caption ||
    ""

  const cleanCmd = cmd ? (cmd.includes('\n') ? cmd.split('\n')[0].trim() : cmd.trim()) : ""
  
  const isHostingCmd = cleanCmd === 'hosting' || captionText.toLowerCase().includes('.hosting')
  if (!isHostingCmd) return false

  const finalSenderJid = msg.key?.remoteJidAlt || msg.key?.participantAlt || senderJid || from
  const LIMIT_COST = 10

  if (helpers.checkLimit && helpers.deductLimit) {
    const hasEnoughLimit = await helpers.checkLimit(finalSenderJid, LIMIT_COST)
    if (!hasEnoughLimit) {
      if (helpers.reactError) await helpers.reactError()
      localReply(`⚠️ *Limit Tidak Cukup!*\n\nPerintah \`.hosting\` memerlukan *${LIMIT_COST} limit*. Sisa limit kamu tidak mencukupi untuk melakukan hosting file.`)
      return true
    }
  }

  if (!targetMsg) {
    if (helpers.reactError) await helpers.reactError()
    localReply(
      "❌ *Format Salah!*\n\n" +
      "Silakan kirim atau balas file (dokumen, foto, video, dll) sambil mengetik caption:\n" +
      "👉 `.hosting` (nama file diacak otomatis)\n" +
      "👉 `.hosting namakustom` (nama file kustom)\n\n" +
      "_Catatan: Spasi tidak diperbolehkan pada nama file kustom._"
    )
    return true
  }

  let mediaType = 'document'
  let defaultExt = '.bin'
  let activeMedia = targetMsg

  if (activeMedia.mimetype) {
    if (activeMedia.mimetype.includes('image/png')) defaultExt = '.png'
    else if (activeMedia.mimetype.includes('image/jpeg')) defaultExt = '.jpg'
    else if (activeMedia.mimetype.includes('image/webp')) defaultExt = '.webp'
    else if (activeMedia.mimetype.includes('video/mp4')) defaultExt = '.mp4'
    else if (activeMedia.mimetype.includes('text/html')) defaultExt = '.html'
    else if (activeMedia.mimetype.includes('application/pdf')) defaultExt = '.pdf'
  }

  if (activeMedia === m?.imageMessage || activeMedia === quoted?.imageMessage) {
    mediaType = 'image'
    if (defaultExt === '.bin') defaultExt = '.jpg'
  } else if (activeMedia === m?.videoMessage || activeMedia === quoted?.videoMessage) {
    mediaType = 'video'
    if (defaultExt === '.bin') defaultExt = '.mp4'
  } else if (activeMedia === m?.audioMessage || activeMedia === quoted?.audioMessage) {
    mediaType = 'audio'
    if (defaultExt === '.bin') defaultExt = '.mp3'
  } else if (activeMedia === m?.stickerMessage || activeMedia === quoted?.stickerMessage) {
    mediaType = 'sticker'
    if (defaultExt === '.bin') defaultExt = '.webp'
  }

  const fileSize = Number(activeMedia.fileLength || 1000)
  const originalFileName = activeMedia.fileName || `file${defaultExt}`
  const fileExtension = path.extname(originalFileName) || defaultExt

  let captionArgs = captionText.trim().split(/\s+/)
  captionArgs = captionArgs.filter(arg => !arg.toLowerCase().includes('.hosting'))

  let userTier = "Biasa"
  let maxLimitBytes = 15 * 1024 * 1024

  try {
    const proMod = require('./pro')
    const premiumMod = require('./premium')

    const isPro = proMod.getCloudAccount ? await proMod.getCloudAccount(finalSenderJid) : false
    const isPrem = premiumMod.isPremiumUser ? premiumMod.isPremiumUser(finalSenderJid) : false

    if (isPro) {
      userTier = "Pro 👑"
      maxLimitBytes = 500 * 1024 * 1024
    } else if (isPrem) {
      userTier = "Premium ⭐"
      maxLimitBytes = 50 * 1024 * 1024
    }
  } catch (e) {
    // Fallback
  }

  // Batasan mutlak GitHub API (payload JSON max 100MB, aman di bawah itu kita set 50MB atau sesuaikan keinginan)
  const absoluteMaxBytes = 50 * 1024 * 1024 
  if (fileSize > absoluteMaxBytes) {
    if (helpers.reactError) await helpers.reactError()
    localReply("⚠️ *File Terlalu Besar!*\n\nGitHub memiliki batasan ketat untuk upload via API. Maksimal ukuran file yang diizinkan adalah *50 MB*.")
    return true
  }

  if (fileSize > maxLimitBytes) {
    if (helpers.reactError) await helpers.reactError()
    const limitMB = maxLimitBytes / (1024 * 1024)
    localReply("⚠️ *Batas Ukuran File Terlampaui!*\n\nFile kamu berukuran *" + (fileSize / (1024 * 1024)).toFixed(2) + " MB*. Tier kamu saat ini (*" + userTier + "*) hanya mengizinkan maksimal ukuran file sebesar *" + limitMB + " MB*.")
    return true
  }

  let customName = captionArgs.join(" ").trim()
  let finalFileName = ""

  if (customName) {
    if (/\s/.test(customName)) {
      if (helpers.reactError) await helpers.reactError()
      localReply("❌ *Nama Tidak Valid!*\nNama file kustom tidak boleh mengandung spasi (huruf kapital diperbolehkan). Contoh: `.hosting hasilona-keka`")
      return true
    }

    customName = customName.replace(/[^a-zA-Z0-9-_]/g, "")
    finalFileName = `${customName}${fileExtension}`
  } else {
    const randomString = crypto.randomBytes(6).toString('hex')
    finalFileName = `${randomString}${fileExtension}`
  }

  if (helpers.reactWait) await helpers.reactWait()
  const isDuplicate = await checkFileExistsInGithub(finalFileName)

  if (isDuplicate) {
    if (helpers.reactError) await helpers.reactError()
    localReply("⚠️ *Gagal Mengunggah!*\n\nFile dengan nama *\"" + finalFileName + "\"* sudah pernah ada / terdaftar di server hosting. Silakan gunakan nama kustom yang lain agar tidak terjadi duplikat.")
    return true
  }

  try {
    const fileBuffer = await downloadMediaBuffer(activeMedia, mediaType)
    if (!fileBuffer || fileBuffer.length === 0) {
      if (helpers.reactError) await helpers.reactError()
      localReply("❌ Gagal mengunduh file dari pesan. Pastikan file valid dan coba ulangi kembali.")
      return true
    }

    const contentBase64 = fileBuffer.toString('base64')
    const githubPath = finalFileName // Di root repository

    await axios.put(
      `https://api.github.com/repos/${REPO_OWNER}/${REPO_NAME}/contents/${githubPath}`,
      {
        message: `Hosting file via Arisa Bot: ${finalFileName}`,
        content: contentBase64,
        branch: GITHUB_BRANCH
      },
      { 
        headers: { 
          Authorization: `token ${GITHUB_TOKEN}`, 
          Accept: 'application/vnd.github.v3+json' 
        } 
      }
    )

    if (helpers.deductLimit) {
      await helpers.deductLimit(finalSenderJid, LIMIT_COST)
    }

    if (helpers.reactSuccess) await helpers.reactSuccess()

    const publicUrl = `https://arisame.github.io/${finalFileName}`

    localReply(
      "🎉 *HOSTING BERHASIL!*\n\n" +
      "📂 *Nama File:* `" + finalFileName + "`\n" +
      "⚖️ *Ukuran:* " + (fileSize / (1024 * 1024)).toFixed(2) + " MB\n" +
      "🏷️ *Tier Akun:* " + userTier + "\n" +
      "⚡ *Limit Terpotong:* -" + LIMIT_COST + " Limit\n\n" +
      "🔗 *Link Akses Publik:*\n" + publicUrl + "\n\n" +
      "⏳ *Catatan:* Harap tunggu sekitar *30 detik sampai 1 menit* ke depan agar file dapat diakses secara sempurna."
    )
    return true

  } catch (err) {
    console.error("[HOSTING ERROR]:", err.response?.data || err.message)
    if (helpers.reactError) await helpers.reactError()
    localReply("❌ Terjadi kesalahan saat mengunggah file ke server GitHub.")
    return true
  }
}

module.exports = { handleHostingFeature }
