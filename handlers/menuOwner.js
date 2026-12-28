const fs = require('fs')
const path = require('path')

async function handleOwnerTools(sock, msg, from, rawSenderJid, cmd, args, localReply, ctx, helpers) {
  
  // ===== COMMAND OWNER: TAMBAH LIMIT MANUAL (.addlimit 6285xxx 100) =====
  if (cmd === 'addlimit') {
    const OWNER_NUMBER = "@s.whatsapp.net" // Ganti dengan nomor owner lu
    const isOwnerBot = ctx.senderJid === OWNER_NUMBER || ctx.senderJid === OWNER_NUMBER.split('@')[0]
    
    if (!isOwnerBot) return false

    // Memisahkan target nomor dan jumlah limit dari argumen
    const parts = args.trim().split(/\s+/)
    let targetInput = parts[0]
    let amountInput = parts[1]

    if (!targetInput || !amountInput || isNaN(amountInput)) {
      if (helpers.reactError) await helpers.reactError()
      localReply("Format salah! Contoh: `.addlimit 62857xxx 100`")
      return true
    }

    if (!targetInput.endsWith('@s.whatsapp.net')) {
      targetInput = targetInput.replace(/[^0-9]/g, '') + '@s.whatsapp.net'
    }

    const pureTarget = targetInput.split('@')[0].split(':')[0]
    const parsedAmount = parseInt(amountInput)

    if (helpers.reactWait) await helpers.reactWait()

    // Panggil mesin penambah limit dari limit.js melalui require tadi
    const limitManager = require('../plugin/limit') // Pastikan path require lu bener
    const updatedData = limitManager.addManualLimit(targetInput, parsedAmount)

    if (helpers.reactSuccess) await helpers.reactSuccess()
    localReply(
      `✅ *BERHASIL MENAMBAH LIMIT USER!*\n\n` +
      `• Target Nomor: @${pureTarget}\n` +
      `• Jumlah Ditambah: +${parsedAmount} Limit\n` +
      `• Total Sisa Limit: *${updatedData.remainingLimit}*`
    )
    return true
  }
  
  
  
}

module.exports = { handleOwnerTools }
