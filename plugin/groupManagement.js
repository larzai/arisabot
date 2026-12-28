const fs = require('fs')
const path = require('path')
const adminOnlyDb = require("../plugin/adminOnly")

const dbPath = path.join(__dirname, "../database/groupManagement.json")

// Fungsi untuk membaca database JSON
function readDB() {
  if (!fs.existsSync(dbPath)) {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true })
    fs.writeFileSync(dbPath, JSON.stringify({}, null, 2))
    return {}
  }
  const dataRaw = fs.readFileSync(dbPath, "utf8").trim()
  if (!dataRaw) {
    fs.writeFileSync(dbPath, JSON.stringify({}, null, 2))
    return {}
  }
  return JSON.parse(dataRaw)
}

// Fungsi untuk menulis database JSON
function writeDB(data) {
  fs.writeFileSync(dbPath, JSON.stringify(data, null, 2))
  return true
}

/**
 * MAIN HANDLER GROUP MANAGEMENT
 * Urutan parameter resmi: (sock, msg, from, senderJid, cmd, args, localReply, ctx, helpers)
 */
async function handleGroupManagement(sock, msg, from, rawSenderJid, cmd, args, localReply, ctx, helpers = {}) {
  const isGroup = from.endsWith("@g.us")
  if (!isGroup) return false
  
  const isAdmin = ctx.isAdmin || false
  const isOwnerBot = ctx.isOwnerBot || false
  
  const keyAlt = msg.key?.remoteJidAlt || msg.key?.participantAlt
  let senderJid = rawSenderJid
  if (keyAlt && keyAlt.endsWith('@s.whatsapp.net')) senderJid = keyAlt
  const pureSenderNumber = senderJid.split('@')[0].split(':')[0]

  const db = readDB()

  // ==========================================
  // COMMAND 1: KONSUMSI VARIABEL (.g <variabel> / .g list)
  // ==========================================
  if (cmd === "g") {
    if (!(await helpers.requireGroupPlus())) return true
    
    const subCmd = args.trim().toLowerCase()
    
    if (!subCmd) {
      return localReply(
        "Format salah. Penggunaan:\n" +
        "> *.g list* (melihat daftar)\n" +
        "> *.g <nama_variabel>* (melihat isi variabel)"
      )
    }

    // Aksi: list
    if (subCmd === "list") {
      if (!db[from] || Object.keys(db[from]).length === 0) {
        return localReply("Grup ini belum memiliki daftar variabel manajemen. Hubungi Administrator untuk menambahkannya melalui perintah *.gm add*.")
      }
      
      let teksList = `📋 *DAFTAR VARIABEL MANAJEMEN GRUP*\n\n`
      Object.keys(db[from]).forEach((key, index) => {
        teksList += `> .g *${key}*\n`
      })
      teksList += `\n_Gunakan perintah *.g <nama_variabel>* untuk melihat detail konten._`
      return localReply(teksList)
    }
    
    // Aksi: placeholder
    if (subCmd === "placeholder") {
      let teksPlaceHolder = `
📋 *DAFTAR PLACEHOLDER MANAJEMEN GRUP*

> #{tag}#
> #{dateNow}#
> #{timeNow}#
> #{senderName}#
> #{senderNumber}#
> #{groupName}#
> #{senderStatus}#
> #{bioMember}#
> #{statusGroup}#

_Gunakan perintah *.gm <aksi> <nama_variabel> <teks>* untuk membuat menejemen grup baru._
`
      return localReply(teksPlaceHolder)
    }
    
    // Aksi: operator
    if (subCmd === "operator") {
      let teksPlaceHolder = `
📋 *DAFTAR OPERATOR MANAJEMEN GRUP*

- *add:* untuk menambahkan daftar baru.
- *edit:* untuk mengedit daftar.
- *delete:* untuk menghapus daftar.

_Gunakan perintah *.gm <aksi> <nama_variabel> <teks>* untuk membuat menejemen grup baru._
`
      return localReply(teksPlaceHolder)
    }
    
    // Aksi: Memanggil variabel spesifik
    if (!db[from] || !db[from][subCmd]) {
      return localReply(`Variabel *"${subCmd}"* tidak ditemukan di grup ini.\nKetik *.g list* untuk melihat daftar variabel yang tersedia.`)
    }
    
    const targetData = db[from][subCmd]
    let isiTeks = targetData.text
    
    const arrayMentions = [`${targetData.updatedBy}@s.whatsapp.net`]
    
    if (isiTeks.includes("#{tag}#")) {
      isiTeks = isiTeks.replaceAll(/#{tag}#/g, `@${pureSenderNumber}`)
      arrayMentions.push(`${pureSenderNumber}@s.whatsapp.net`)
    }
    
    if (isiTeks.includes("#{senderStatus}#")) {
      let statusAdminSender = "Member"
      
      const sender = ctx.metadata.participants.find(p => p.phoneNumber === ctx.senderJid)
      
      if (sender) {
        if (sender.admin === "admin") {
          statusAdminSender = "Admin"
        }
      }
      
      isiTeks = isiTeks.replaceAll(/#{senderStatus}#/g, statusAdminSender)
    }
    
    isiTeks = isiTeks
      .replaceAll('#{dateNow}#', helpers.dateNow)
      .replaceAll('#{timeNow}#', helpers.timeNow)
      .replaceAll('#{senderName}#', ctx.pushName)
      .replaceAll('#{senderNumber}#', ctx.cleanSenderJid)
      .replaceAll('#{groupName}#', ctx.metadata.subject)
    
    const waktuEditTerakhir = targetData.timestamp ? new Date(targetData.timestamp).toLocaleString("id-ID", {
      timeZone: "Asia/Jakarta",
      dateStyle: "medium",
      timeStyle: "short"
    }) : "Waktu tidak diketahui"

    const formatBalasan = `📌 *Group Management*\n\n
${isiTeks}\n\n
──────────────────────
✏️Terakhir diedit oleh:\n@${targetData.updatedBy}\n (${waktuEditTerakhir})`
    
    await sock.sendMessage(from, {
      text: formatBalasan,
      mentions: arrayMentions,
      ...helpers.defaultContextInfo()
    }, { quoted: msg })

    return true
  }
  
  if (ctx.isGroup) {
    const cekAdminOnly = adminOnlyDb.isOnlyAdminOn(from);
    if (!ctx.isOwnerBot) {
      if (cekAdminOnly && !ctx.isAdmin) {
        return
      }
    }
  }
  
  // ==========================================
  // COMMAND 2: MANAGEMENT VARIABEL ADMIN (.gm <action> <variabel> <text>)
  // ==========================================
  if (cmd === 'gm') {
    if (!(await helpers.requireGroupPlus())) return true
    if (!isAdmin && !isOwnerBot) {
      return localReply("Akses ditolak. Perintah ini hanya dapat digunakan oleh *Administrator Grup*.")
    }

    const parts = args.trim().split(/\s+/)
    const action = parts[0]?.toLowerCase()
    const variable = parts[1]?.toLowerCase()
    
    if (["list", "placeholder", "operator"].includes(variable)) {
      localReply(`Variable tidak boleh bernama *${variable}*.`)
      if (helpers.reactError) await helpers.reactError()
      return
    }
    
    if (!action || !['add', 'edit', 'delete'].includes(action)) {
      return localReply(
        "Aksi tidak valid. Format penggunaan:\n" +
        "> *.gm add <variabel> <teks>*\n" +
        "> *.gm edit <variabel> <teks>*\n" +
        "> *.gm delete <variabel>*"
      )
    }
    
    if (!variable) {
      return localReply(`Silakan masukkan nama variabel. Contoh: *.gm ${action} aturan*`)
    }
    
    const textRaw = ctx.textRaw || ""
    const variableIndex = textRaw.toLowerCase().indexOf(variable)
    let textTarget = ""
    
    if (variableIndex !== -1) {
      textTarget = textRaw.substring(variableIndex + variable.length).trim()
    } else {
      textTarget = args.slice(parts[0].length + parts[1].length + 2).trim()
    }

    if (!db[from]) db[from] = {}

    // Aksi: ADD
    if (action === 'add') {
      if (db[from][variable]) {
        return localReply(`Variabel *"${variable}"* sudah terdaftar.\nGunakan perintah *.gm edit ${variable} <teks>* untuk memperbarui isi.`)
      }
      if (!textTarget) return localReply("Konten teks tidak boleh kosong.")

      db[from][variable] = {
        text: textTarget,
        updatedBy: pureSenderNumber,
        timestamp: Date.now()
      }
      writeDB(db)
      if (helpers.reactSuccess) await helpers.reactSuccess()
      return localReply(`Sukses menambahkan variabel baru *"${variable}"* ke dalam manajemen grup.`)
    }

    // Aksi: EDIT
    if (action === 'edit') {
      if (!db[from][variable]) {
        return localReply(`Variabel *"${variable}"* belum terdaftar. Silakan buat baru menggunakan perintah *.gm add ${variable} <teks>*.`)
      }
      if (!textTarget) return localReply("Teks perubahan tidak boleh kosong.")

      db[from][variable] = {
        text: textTarget,
        updatedBy: pureSenderNumber,
        timestamp: Date.now()
      }
      writeDB(db)
      if (helpers.reactSuccess) await helpers.reactSuccess()
      return localReply(`Sukses memperbarui konten variabel *"${variable}"*.`)
    }

    // Aksi: DELETE
    if (action === 'delete') {
      if (!db[from][variable]) {
        return localReply(`Variabel *"${variable}"* tidak ditemukan di dalam grup ini.`)
      }

      delete db[from][variable]
      if (Object.keys(db[from]).length === 0) delete db[from]
      
      writeDB(db)
      if (helpers.reactSuccess) await helpers.reactSuccess()
      return localReply(`Sukses menghapus variabel *"${variable}"* dari manajemen grup.`)
    }
  }

  return false
}

module.exports = {
  handleGroupManagement
}
