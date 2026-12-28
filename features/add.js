const { isWelcomeOn } = require("../plugin/grupwellcome") // Sesuaikan letak path foldernya

module.exports = async (sock, update) => {
  const { id, participants, action } = update
  
  if (!id || !participants) return
  
  // Ambil status dari database grupwellcome.js
  if (!isWelcomeOn(id)) return 

  console.log(`[GROUP UPDATE] Processing ${action} for group: ${id}`)
  
  const metadata = await sock.groupMetadata(id).catch(() => null)
  if (!metadata) return
  
  for (const p of participants) {
    const user = typeof p === "string" ? p : p.id
    if (!user) continue

    const tag = `@${user.split("@")[0]}`
    
    if (action === "add") {
      await sock.sendMessage(id, {
        text: `👋 Welcome ${tag} ke group *${metadata.subject}*`,
        mentions: [user]
      })
    }
    
    if (action === "remove") {
      await sock.sendMessage(id, {
        text: `👋 Bye ${tag} dari group *${metadata.subject}*`,
        mentions: [user]
      })
    }
  }
}
