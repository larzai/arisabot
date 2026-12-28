const fs = require('fs')
const path = require('path')
const stikerPlugin = require("../plugin/sticker.js")
const searchWikipedia = require("../plugin/wikipedia.js")
const { handlePlayFeature } = require("../features/playDownload")
const { handleHostingFeature } = require("../features/anyDeploy")
const QRCODE = require("qrcode")
const bwipjs = require("bwip-js")

async function generateQRCode(text) {
  return await QRCODE.toBuffer(text)
}

async function generateBarcode(text) {
  return await bwipjs.toBuffer({
    bcid: "code128",
    text,
    scale: 3,
    height: 10,
    includetext: true,
  })
}


async function handleToolsFeature(sock, msg, from, rawSenderJid, cmd, args, localReply, ctx, helpers) {
  
  // Play Features
  const playFeatures = await handlePlayFeature(sock, msg, from, rawSenderJid, cmd, args, localReply, ctx, helpers)
  if (playFeatures) return
  
  // Deploy Features
  const deployFeatures = await handleHostingFeature(sock, msg, from, rawSenderJid, cmd, args, localReply, ctx, helpers)
  if (deployFeatures) return
  
  if (cmd === "wiki") {
    const wikiSearch = await searchWikipedia(args)
    console.log(`(${args})`)
    localReply(wikiSearch)
  }
  
  // ===== FITUR STIKER OTOMATIS (.s / .stiker) =====
  if (["s", "stiker", "sticker"].includes(cmd)) {
    const isImage = msg.message?.imageMessage || msg.message?.extendedTextMessage?.contextInfo?.quotedMessage?.imageMessage
    const isVideo = msg.message?.videoMessage || msg.message?.extendedTextMessage?.contextInfo?.quotedMessage?.videoMessage
    
    if (!isImage && !isVideo) {
      return localReply("Kirim gambar/video dengan _caption_ *.s* atau _reply_ medianya dengan *.s*!")
    }
    
    const videoDuration = msg.message?.videoMessage?.seconds || msg.message?.extendedTextMessage?.contextInfo?.quotedMessage?.videoMessage?.seconds
    if (isVideo && videoDuration > 7) {
      return localReply("Durasi video terlalu panjang, maksimal durasi 7 detik agar dapat menjadi stiker animasi.")
    }
    
    const cost = 5
    if (!helpers.consumeLimit(cost)) {
      if (helpers.reactError) await helpers.reactError()
      const sisa = helpers.getLimitInfo().remainingLimit
      return localReply(`*Limit Habis!* Butuh *${cost} limit*, sisa limitmu: *${sisa === Infinity ? "Unlimited" : sisa}*.`)
    }
    
    if (helpers.reactWait) await helpers.reactWait()
    try {
      const { downloadMediaMessage } = require("@whiskeysockets/baileys")
      
      let targetMsg;
      let mimeType;
      
      if (msg.message?.imageMessage || msg.message?.videoMessage) {
        targetMsg = msg
        mimeType = msg.message?.imageMessage ? "image/jpeg" : "video/mp4"
      } else {
        targetMsg = { message: msg.message.extendedTextMessage.contextInfo.quotedMessage }
        mimeType = msg.message.extendedTextMessage.contextInfo.quotedMessage.imageMessage ? "image/jpeg" : "video/mp4"
      }
      
      const mediaBuffer = await downloadMediaMessage(targetMsg, "buffer", {})
      
      const mediaObject = {
        mimetype: mimeType,
        data: mediaBuffer
      }
      
      const metadataSticker = {
        packName: "Arisa Assistant",
        packPublish: "wa.me/6285669690653"
      }
      
      const stickerPath = await stikerPlugin.writeExif(mediaObject, metadataSticker)
      
      await sock.sendMessage(from, { sticker: fs.readFileSync(stickerPath) }, { quoted: msg })
      
      if (fs.existsSync(stickerPath)) {
        fs.unlinkSync(stickerPath)
      }
      
      if (helpers.reactSuccess) await helpers.reactSuccess()
    } catch (err) {
      console.error("Gagal membuat stiker:", err)
      if (helpers.giveLimit) helpers.giveLimit(cost)
      if (helpers.reactError) await helpers.reactError()
      localReply("Gagal memproses stiker.")
    }
    return true
  }
  
  // ===== FITUR AMBIL/DOWNLOAD STIKER (.getsticker / .getstiker) =====
  if (["getsticker", "getstiker"].includes(cmd)) {
    const isSticker = msg.message?.extendedTextMessage?.contextInfo?.quotedMessage?.stickerMessage
    
    if (!isSticker) {
      return localReply("_Reply_ stiker yang mau lu ambil gambarnya/videonya dengan ketik *.getsticker*!")
    }
    
    if (helpers.reactWait) await helpers.reactWait()
    try {
      const { downloadMediaMessage } = require("@whiskeysockets/baileys")
      
      const targetMsg = { message: msg.message.extendedTextMessage.contextInfo.quotedMessage }
      const stickerBuffer = await downloadMediaMessage(targetMsg, "buffer", {})
      
      const isStickerAnimasi = stickerBuffer.toString("utf-8").includes("ANIM")
      if (isStickerAnimasi) {
        const videoUrl = await stikerPlugin.webp2mp4File(stickerBuffer)
        
        await sock.sendMessage(from, { 
          video: { url: videoUrl }, 
          caption: "Berhasil _convert_ stiker animasi ke Video!" 
        }, { quoted: msg })
        
      } else {
        await sock.sendMessage(from, { 
          image: stickerBuffer, 
          caption: "Berhasil _convert_ stiker ke Foto!" 
        }, { quoted: msg })
      }

      if (helpers.reactSuccess) await helpers.reactSuccess()
    } catch (err) {
      console.error("Gagal mengambil stiker:", err)
      if (helpers.reactError) await helpers.reactError()
      localReply("Gagal mengambil media dari stiker tersebut.")
    }
    return true
  }
  
  // ===== QRCODE =====
  if (cmd === "qrcode") {
    if (helpers.reactWait) await helpers.reactWait()
    
    const cost = 5
    if (!helpers.consumeLimit(cost)) {
      if (helpers.reactError) await helpers.reactError()
      const sisa = helpers.getLimitInfo().remainingLimit
      return localReply(`*Limit Habis!* Butuh *${cost} limit*, sisa limitmu: *${sisa === Infinity ? "Unlimited" : sisa}*.`)
    }
    
    const qrCodeBuffer = await generateQRCode(args)
    
    await sock.sendMessage(from, {
      image: qrCodeBuffer,
      caption: `Generate QRCode: ${args}`,
      ...helpers.defaultContextInfo()
    }, { quoted: msg })
  }
  
  // ===== BAR CODE =====
  if (cmd === "barcode") {
    if (helpers.reactWait) await helpers.reactWait()
    
    const cost = 5
    if (!helpers.consumeLimit(cost)) {
      if (helpers.reactError) await helpers.reactError()
      const sisa = helpers.getLimitInfo().remainingLimit
      return localReply(`*Limit Habis!* Butuh *${cost} limit*, sisa limitmu: *${sisa === Infinity ? "Unlimited" : sisa}*.`)
    }
    
    const barcodeBuffer = await generateBarcode(args)
    
    await sock.sendMessage(from, {
      image: barcodeBuffer,
      caption: `Generate Bar Code: ${args}`,
      ...helpers.defaultContextInfo()
    }, { quoted: msg })
  }
  
  
  // Cari Kode
  if (cmd === "word") {
    
    const mode = ctx.arg[0];
    const target = ctx.arg[1];
    
    if (mode === "search") {
      if (!target) {
        return localReply("Masukkan kata yang ingin dicari.\nContoh: .word search cinta [paragraf teks di sini]");
      }
      
      const textRaw = ctx.textRaw || "";
      const targetIndex = textRaw.indexOf(target);
      
      if (targetIndex === -1) {
        return localReply(`Kata "${target}" tidak ditemukan.`);
      }
      
      const textToSearch = textRaw.substring(targetIndex + target.length).trim();
      
      if (!textToSearch) {
        return localReply("Silakan masukkan teks atau paragraf yang ingin dicari setelah kata target.");
      }
      
      const lines = textToSearch.split(/\r?\n/);
      const targetLower = target.toLowerCase();
      
      let total = 0;
      const hasil = [];
      
      lines.forEach((line, lineIndex) => {
        const lower = line.toLowerCase();
        let pos = 0;
        
        while ((pos = lower.indexOf(targetLower, pos)) !== -1) {
          total++;
          hasil.push(
            `Kata ${total}: baris ${lineIndex + 1}, simbol ke ${pos + 1}`
          );
          pos += targetLower.length;
        }
      });
      
      if (!hasil.length) {
        return localReply(`Kata "${target}" tidak ditemukan di dalam teks yang diberikan.`);
      }
      
      return localReply(
        `📋 *Hasil Pencarian Kata*\n\n${hasil.join("\n")}\n\n🔢 *Total ditemukan:* ${total}`
      );
    }
  }
  
  
}

module.exports = { handleToolsFeature }
