const fs = require('fs')
const path = require('path')
const { getCloudAccount } = require('../features/pro')

const reportCooldowns = new Map();
const warnedUsers = new Map(); 

async function handleMenuInfo(sock, msg, from, rawSenderJid, cmd, args, localReply, ctx, helpers) {
  
  // ===== Report Features =====
  if (cmd === "report") {
    const userId = ctx.senderJid;
    const now = Date.now();
    const cooldownAmount = 60 * 1000;
    
    if (reportCooldowns.has(userId)) {
      const expirationTime = reportCooldowns.get(userId) + cooldownAmount;
  
      if (now < expirationTime) {
        if (warnedUsers.has(userId)) { return; }
        
        const timeLeft = Math.ceil((expirationTime - now) / 1000);
        if (helpers.reactError) await helpers.reactError();
        
        warnedUsers.set(userId, true);
        return await sock.sendMessage(ctx.from, { 
          text: `Mohon tunggu *${timeLeft} detik* lagi sebelum mengirim report baru.` 
        });
      }
    }
    
    if (args.length < 10) {
      if (helpers.reactError) await helpers.reactError()
      localReply("Text terlalu sedikit, minimal 10 karakter.")
      return
    }
    
    if (args.length > 1200) {
      const stickerPath = path.join(__dirname, '../assets/sticker/1.webp'); 
      await sock.sendMessage(from, { sticker: fs.readFileSync(stickerPath) }, { quoted: msg });
    }
    
    if (args.length > 3000) {
      if (helpers.reactError) await helpers.reactError()
      localReply("Text terlalu banyak, maximal 2000 karakter.")
      return
    }
    
    if (helpers.reactCustom) await helpers.reactCustom("📪");
    await helpers.delay(700);
    if (helpers.reactCustom) await helpers.reactCustom("📭");
    await helpers.delay(700);
    
    const teksKeOwner = `📢 *REPORT BARU!*\n- *Dari:* ${ctx.senderJid}\n- *Waktu:* ${helpers.timeFull}\n- *Isi:* ${args}`;
    await sock.sendMessage("120363396058050242@g.us", { text: teksKeOwner });
    
    reportCooldowns.set(userId, now);
    if (helpers.reactCustom) await helpers.reactCustom("📬");
    await helpers.delay(1000);
    if (helpers.reactCustom) await helpers.reactCustom("📫");
    await helpers.delay(700);
    
    setTimeout(() => {
      reportCooldowns.delete(userId);
      warnedUsers.delete(userId);
    }, cooldownAmount);
  }
  
  // ===== Help Features =====
  if (cmd === "help") {
    localReply("Ups, saat ini naturalLanguangeArisa sedang mengalami masalah.")
  }
  
  if (cmd === "cekme") {
    if (helpers.reactWait) await helpers.reactWait()
    
    const limitTampil = await helpers.cekLimitData()
    const dataCloud = await getCloudAccount(ctx.cleanSenderJid)
    localReply(`Hai ${ctx.pushName}
*Status:* ${helpers.isProUser ? "💎 Pro" : helpers.isPremiumUser ? "⭐ Premium" : "Free User"}
*Limit:*  ${limitTampil}
*Sender Lid:* ${ctx.senderLid}
*Sender Number:* ${ctx.senderJid}
*Kanalisa Account:* ${!!dataCloud ? "Terdaftar" : "Tidak Terdaftar"}
*Penghargaan:* Tidak Ada

`)
  }
  
  
  
  
  
  
  
  
}

module.exports = { handleMenuInfo }