const config = require("./config")
const { checkAndClearExpiredProUsers } = require('./features/pro')
const { checkAndClearExpiredPremiumUsers } = require('./plugin/premium.js')
const { checkAndClearExpiredGroupPlus } = require('./plugin/groupPlus.js')

const makeWASocket = require("@whiskeysockets/baileys").default
const {
  useMultiFileAuthState,
  getUrlInfo,
  prepareWAMessageMedia,
  DisconnectReason
} = require("@whiskeysockets/baileys")

const P = require("pino")
const qrcode = require("qrcode-terminal")

const messageHandler = require("./handlers/message")
const groupHandler = require("./features/add")
const scurityKickHandler = require("./features/scuritykick")

async function startBot() {
  const { state, saveCreds } = await useMultiFileAuthState("./auth")
  
  const sock = makeWASocket({
    auth: state,
    logger: P({ level: "silent" }),
    printQRInTerminal: config.methodLogin === "qr",
    browser: ["Ubuntu", "Chrome", "20.0.04"], // Browser format standar agar WhatsApp tidak curiga
    customUploadHosts: [
      { hostname: 'upload.whatsapp.net', maxContentLengthBytes: 16_000_000 }
    ],
    linkPreviewImageThumbnailWidth: 1080
  })
  
  sock.ev.on("creds.update", saveCreds)

  let pairingSent = false
  let proCleanerInterval = null 
  let premiumCleanerInterval = null 
  let groupPlusCleanerInterval = null 
  
  sock.ev.on("connection.update", async (update) => {
    const { connection, qr, lastDisconnect } = update
  
    // Ambil status registrasi terbaru langsung dari state terkini mase
    const isLoggedIn = state.creds?.registered
  
    if (config.methodLogin === "qr" && qr) {
      qrcode.generate(qr, { small: true })
    }
  
    // FIX LOGIC PAIRING: Dipicu jika memilih metode code DAN belum login/terbaca registrasinya
    if (config.methodLogin === "code" && !isLoggedIn && !pairingSent) {
      pairingSent = true
  
      setTimeout(async () => {
        try {
          // Bersihkan karakter aneh dari nomor di config jika ada
          const cleanNumber = config.cleanBotNumber.replace(/\D/g, "")
          const code = await sock.requestPairingCode(cleanNumber)
          
          console.log("\n========================================")
          console.log(`ARISA PAIRING CODE BROW: ${code}`)
          console.log("========================================\n")
        } catch (e) {
          console.log("Gagal ambil pairing code, mencoba ulang...", e.message)
          pairingSent = false // reset agar bisa mencoba ulang jika gagal request awal
        }
      }, 3000) // Beri jeda 3 detik agar internal session Baileys siap seutuhnya
    }
    
    if (connection === "open") {
      console.log("BOT CONNECTED SUKSES")
      
      if (proCleanerInterval) clearInterval(proCleanerInterval)
      proCleanerInterval = setInterval(() => {
        checkAndClearExpiredProUsers(sock)
      }, 60000)
      
      if (premiumCleanerInterval) clearInterval(premiumCleanerInterval)
      premiumCleanerInterval = setInterval(() => {
        checkAndClearExpiredPremiumUsers(sock)
      }, 60000)

      if (groupPlusCleanerInterval) clearInterval(groupPlusCleanerInterval)
      groupPlusCleanerInterval = setInterval(() => {
        checkAndClearExpiredGroupPlus(sock)
      }, 60000)
    }
    
    if (connection === "close") {
      const status = lastDisconnect?.error?.output?.statusCode
        
      console.log("DISCONNECT")
      console.log("STATUS:", status)
      
      if (proCleanerInterval) { clearInterval(proCleanerInterval); proCleanerInterval = null; }
      if (premiumCleanerInterval) { clearInterval(premiumCleanerInterval); premiumCleanerInterval = null; }
      if (groupPlusCleanerInterval) { clearInterval(groupPlusCleanerInterval); groupPlusCleanerInterval = null; }
      
      const shouldReconnect = status !== DisconnectReason.loggedOut
        
      if (shouldReconnect) {
        setTimeout(() => {
          startBot()
        }, 3000)
      }
    }
  })
  
  sock.ev.on("messages.upsert", async ({ messages }) => {
    const msg = messages[0]
    if (!msg || !msg.message || msg.key.fromMe) return
    
    console.log("RAW:", msg)
    await messageHandler(sock, msg)
  })
  
  sock.ev.on("group-participants.update", async (update) => {
    try {
      await groupHandler(sock, update)
      await scurityKickHandler(sock, update)
    } catch (err) {
      console.log(err)
    }
  })
}

startBot()
