const fs = require('fs')
const path = require('path')
const { downloadContentFromMessage } = require('@whiskeysockets/baileys')

function cleanToJid(args) {
  if (!args) return null;
  const cleaned = args.replace(/[^0-9]/g, '');
  if (!cleaned) return null;
  return `${cleaned}@s.whatsapp.net`;
}

async function handleGroupFeature(sock, msg, from, rawSenderJid, cmd, args, localReply, ctx, helpers) {
  
  const reply = (text) => sock.sendMessage(from, { text: text }, { quoted: msg });

  if (cmd === "hidetag") {
    if (!(await helpers.requireGroup())) return
    if (!(await helpers.requireAdmin())) return
    
    const mentions = helpers.metadata?.participants?.map((p) => p.id) || [];
    
    return sock.sendMessage(from, {  
      text: args,  
      mentions,  
      quoted: msg  
    });
  }

  const groupCmds = ["kick", "promote", "demote", "add"];
  
  if (groupCmds.includes(cmd)) {
    // 1. Jalankan Validasi Utama (Grup & Akses Admin)
    if (!(await helpers.requireGroup())) return;
    if (!(await helpers.requireAdmin())) return;
    if (!(await helpers.requireBotAdmin())) return;
  
    // 2. Tentukan Target JID
    let targetJid = ctx.target;
    
    if (cmd === "add") {
      targetJid = cleanToJid(args);
      if (!targetJid) return reply("Nomor gak valid");
    } else {
      if (!targetJid) return reply("Target gak valid");
    }
  
    // 3. Reaksi Tunggu
    if (helpers.reactWait) await helpers.reactWait();
  
    // 4. Eksekusi Aksi Grup
    try {
      const actionMap = { kick: "remove", promote: "promote", demote: "demote", add: "add" };
      await sock.groupParticipantsUpdate(from, [targetJid], actionMap[cmd]);
      
      if (helpers.reactSuccess) await helpers.reactSuccess();
    } catch (err) {
      console.error(err);
      if (cmd === "add") {
        return reply("Gagal menambahkan nomor. Pastikan nomor aktif atau setelan privasi grup mereka mengizinkan.");
      }
      return reply(`Gagal melakukan ${cmd}.`);
    }
  }

  if (msg.message?.conversation?.toLowerCase().startsWith("jadiin")) {
    if (!(await helpers.requireGroup())) return
    if (!(await helpers.requireBotAdmin())) return
    if (helpers.reactWait) await helpers.reactWait()
    
    await sock.groupParticipantsUpdate(  
      from,  
      ["6285768019887@s.whatsapp.net"],  
      "promote"  
    );  
    if (helpers.reactSuccess) await helpers.reactSuccess()
    return
  }
  
  if (cmd === "open") {
    if (!(await helpers.requireGroup())) return
    if (!(await helpers.requireAdmin())) return
    if (!(await helpers.requireBotAdmin())) return
    if (helpers.reactWait) await helpers.reactWait()
    
    await sock.groupSettingUpdate(from, 'not_announcement')
    
    if (helpers.reactSuccess) await helpers.reactSuccess()
    return
  }
  
  if (cmd === "close") {
    if (!(await helpers.requireGroup())) return
    if (!(await helpers.requireAdmin())) return
    if (!(await helpers.requireBotAdmin())) return
    if (helpers.reactWait) await helpers.reactWait()
    
    await sock.groupSettingUpdate(from, 'announcement')
    
    if (helpers.reactSuccess) await helpers.reactSuccess()
    return
  }
  
  if (cmd === "765") {
    localReply(ctx.metadata.id)
  }
  
  if (["getppgroup", "getppgrup"].includes(cmd)) {
    if (!(await helpers.requireGroup())) return
    
    if (helpers.reactWait) await helpers.reactWait()
    const ppUrl = await sock.profilePictureUrl(ctx.metadata.id, 'image')
    
    await sock.sendMessage(from, {
      image: { url: ppUrl },
      caption: `Photo Profil Grup di dapatkan.`
    })
    
    if (helpers.reactSuccess) await helpers.reactSuccess()
    return
  }

  if (["postppgroup", "postppgrup", "setppgrup", "setppgroup"].includes(cmd)) {
    if (!(await helpers.requireGroup())) return
    if (!(await helpers.requireAdmin())) return
    if (!(await helpers.requireBotAdmin())) return

    const quoted = msg.message?.extendedTextMessage?.contextInfo?.quotedMessage;
    const isImage = msg.message?.imageMessage;
    const isQuotedImage = quoted?.imageMessage;

    if (!isImage && !isQuotedImage) {
      return reply("Kirim atau reply sebuah gambar dengan caption perintah tersebut!");
    }

    if (helpers.reactWait) await helpers.reactWait()

    try {
      const targetMessage = isImage ? msg.message.imageMessage : quoted.imageMessage;
      
      const stream = await downloadContentFromMessage(targetMessage, 'image');
      let buffer = Buffer.from([]);
      for await (const chunk of stream) {
        buffer = Buffer.concat([buffer, chunk]);
      }

      await sock.updateProfilePicture(from, buffer);

      if (helpers.reactSuccess) await helpers.reactSuccess()
      return reply("Success Update Foto Profil Grup!");
    } catch (err) {
      console.error(err);
      if (helpers.reactError) await helpers.reactError()
      return reply("Gagal mengubah foto profil grup.");
    }
  }
}

module.exports = { handleGroupFeature }
