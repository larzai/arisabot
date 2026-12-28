const axios = require('axios')

async function handlePlayFeature(sock, msg, from, rawSenderJid, cmd, args, localReply, ctx, helpers) {
  const cleanCmd = cmd.toLowerCase().trim()

  // ==========================================
  // 1. ENGINE TIKTOK AUDIO PLAYER (.play)
  // ==========================================
  if (cleanCmd === 'play') {
    let textQuery = String(args || "").trim()
    const quotedText = msg.message?.extendedTextMessage?.contextInfo?.quotedMessage?.conversation || 
                       msg.message?.extendedTextMessage?.contextInfo?.quotedMessage?.extendedTextMessage?.text
    let input = quotedText || textQuery

    if (!input) {
      const cmdPrefix = cmd.startsWith('.') ? '' : '.'
      return localReply(`*AUDIO PLAYER*\n> _*Cara Penggunaan:*_ \`${cmdPrefix}${cmd} [Judul Lagu/Artis]\``)
    }

    const cost = 10
    if (!helpers.consumeLimit(cost)) return localReply("Limit habis!")

    if (helpers.reactWait) await helpers.reactWait()

    const magicQuery = `${input} full lirik lagu`

    try {
      console.log(`\n================ [TIKWM MUSIC PLAYER ENGINE] ================`)
      console.log(`[+] Query : ${magicQuery}`)

      const searchRes = await axios.get(`https://www.tikwm.com/api/feed/search?keywords=${encodeURIComponent(magicQuery)}&count=10&cursor=0&web=1&hd=1`)
      const videoList = searchRes.data?.data?.videos || searchRes.data?.data

      if (!videoList || videoList.length === 0) {
        if (helpers.giveLimit) helpers.giveLimit(cost)
        if (helpers.reactError) await helpers.reactError()
        return localReply(`Audio tidak ditemukan untuk pencarian "${input}".`)
      }

      // Ambil yang durasinya paling panjang secara aman
      let video = videoList[0]
      for (let i = 1; i < videoList.length; i++) {
        if (videoList[i].duration > video.duration) {
          video = videoList[i]
        }
      }

      const detailRes = await axios.get(`https://www.tikwm.com/api/?url=https://www.tiktok.com/@share/video/${video.video_id}&hd=1`)
      const audioUrl = detailRes.data?.data?.music_info?.play || video.music_info?.play || video.music

      if (!audioUrl) throw new Error("Gagal mengambil file audio MP3 dari server.")

      await sock.sendMessage(from, {
        audio: { url: audioUrl.startsWith('http') ? audioUrl : 'https://www.tikwm.com' + audioUrl },
        mimetype: 'audio/mpeg',
        fileName: `${video.title || 'audio'}.mp3`,
        ptt: false,
        ...helpers.defaultContextInfo()
      }, { quoted: msg })

      if (helpers.reactSuccess) await helpers.reactSuccess()
      return true
    } catch (err) {
      console.error(`\n[!] Gagal Play Audio Engine: ${err.message}`)
      if (helpers.giveLimit) helpers.giveLimit(cost)
      if (helpers.reactError) await helpers.reactError()
      localReply(`Gagal memproses audio: ${err.message}`)
      return true
    }
  }

  // ==========================================
  // 2. ENGINE DOWNLOADER TIKTOK VIDEO (.tt / .tiktok)
  // ==========================================
  if (/^(ttdl|tiktok|tt|tiktokdl)$/i.test(cleanCmd)) {
    const textQuery = String(args || "").trim()
    const quotedText = msg.message?.extendedTextMessage?.contextInfo?.quotedMessage?.conversation || 
                       msg.message?.extendedTextMessage?.contextInfo?.quotedMessage?.extendedTextMessage?.text
    const input = quotedText || textQuery

    const regex = /(https:\/\/(vt|vm)\.tiktok\.com\/[^\s]+|https:\/\/www\.tiktok\.com\/@[\w.-]+\/video\/\d+)/;
    const parseUrl = input?.match(regex)?.[0];

    const cost = 10
    if (!helpers.consumeLimit(cost)) return localReply("Limit habis!")

    if (helpers.reactWait) await helpers.reactWait()

    try {
      if (parseUrl) {
        console.log(`\n================ [TIKWM DOWNLOAD ENGINE] ================`)
        const res = await axios.get(`https://www.tikwm.com/api/?url=${encodeURIComponent(parseUrl)}&hd=1`)
        if (!res.data || !res.data.data) throw new Error("Gagal mengambil data dari TikWM API.")

        const data = res.data.data
        const captionText = `*TIKTOK DOWNLOADER*\n\n` +
                            `> *Judul*: ${data.title || 'No Title'}\n` +
                            `> *Uploader*: ${data.author?.nickname || data.author?.unique_id || 'Unknown'}\n\n` +
                            `_Mengirim video langsung..._`

        const sthumb = await sock.sendMessage(from, { text: captionText, ...helpers.defaultContextInfo() }, { quoted: msg })

        if (data.images && data.images.length > 0) {
          for (let img of data.images) {
            await sock.sendMessage(from, { image: { url: img }, ...helpers.defaultContextInfo() }, { quoted: sthumb })
          }
        } else if (data.play) {
          await sock.sendMessage(from, {
            video: { url: data.play },
            mimetype: 'video/mp4',
            fileName: `tiktok_${Date.now()}.mp4`,
            ...helpers.defaultContextInfo()
          }, { quoted: sthumb })
        }

        if (helpers.reactSuccess) await helpers.reactSuccess()
        return true
      } 
      else if (input) {
        console.log(`\n================ [TIKWM SEARCH ENGINE] ================`)
        const searchRes = await axios.get(`https://www.tikwm.com/api/feed/search?keywords=${encodeURIComponent(input)}&count=1&cursor=0&web=1&hd=1`)
        const video = searchRes.data?.data?.videos?.[0] || searchRes.data?.data?.[0]
        if (!video) {
          if (helpers.giveLimit) helpers.giveLimit(cost)
          if (helpers.reactError) await helpers.reactError()
          return localReply(`Video tidak ditemukan untuk pencarian "${input}".`)
        }

        let rawPlayUrl = video.hdplay || video.play || video.wmplay
        if (!rawPlayUrl) throw new Error("Url video pencarian kosong dari server api.")
        const finalVideoUrl = rawPlayUrl.startsWith('http') ? rawPlayUrl : 'https://www.tikwm.com' + rawPlayUrl

        const caption = `*TIKTOK DOWNLOADER*\n\n` +
                        `> *Judul:* ${video.title || 'No Title'}\n` +
                        `> *Uploader:* ${video.author?.nickname || video.author?.unique_id || 'Unknown'}`

        await sock.sendMessage(from, {
          video: { url: finalVideoUrl },
          mimetype: 'video/mp4',
          caption: caption,
          fileName: `tiktok_search_${Date.now()}.mp4`,
          ...helpers.defaultContextInfo()
        }, { quoted: msg })

        if (helpers.reactSuccess) await helpers.reactSuccess()
        return true
      } 
      else {
        if (helpers.giveLimit) helpers.giveLimit(cost)
        const cmdPrefix = cmd.startsWith('.') ? '' : '.'
        localReply(`*TIKTOK DOWNLOADER*\n> _*• Search:*_ \`${cmdPrefix}${cmd} [query]\`\n> _*• Download:*_ \`${cmdPrefix}${cmd} [link]\``)
        return true
      }
    } catch (err) {
      console.error(`\n[!] Gagal TikTok Engine: ${err.message}`)
      if (helpers.giveLimit) helpers.giveLimit(cost)
      if (helpers.reactError) await helpers.reactError()
      localReply(`Gagal memproses permintaan TikTok: ${err.message}`)
    }
    return true
  }

  // ==========================================
  // 3. ENGINE DOWNLOADER INSTAGRAM (.igdl)
  // ==========================================
  if (/^(ig|instagdram)$/i.test(cleanCmd)) {
    const textQuery = String(args || "").trim()
    const quotedText = msg.message?.extendedTextMessage?.contextInfo?.quotedMessage?.conversation || 
                       msg.message?.extendedTextMessage?.contextInfo?.quotedMessage?.extendedTextMessage?.text
    const input = quotedText || textQuery
    
    const regex = /(https?:\/\/(?:www\.)?instagram\.com\/(p|reel|tv|stories)\/[a-zA-Z0-9_-]+\/?)/;
    const parseUrl = input?.match(regex)?.[0];
    
    const cost = 10
    if (!helpers.consumeLimit(cost)) return localReply("Limit habis!")

    if (!parseUrl) {
      if (helpers.giveLimit) helpers.giveLimit(cost)
      const cmdPrefix = cmd.startsWith('.') ? '' : '.'
      return localReply(`Cara Penggunaan\n\nMasukkan URL Instagram untuk mengunduh konten\n\nContoh Penggunaan\n> *${cmdPrefix}${cmd} https://www.instagram.com/reel/xxxx/*`);
    }

    if (helpers.reactWait) await helpers.reactWait()

    try {
      console.log(`\n================ [INSTAGRAM AGATZ ENGINE] ================`)
      console.log(`[+] URL : ${parseUrl}`)

      const response = await axios.get(`https://api.agatz.xyz/api/instagram?url=${encodeURIComponent(parseUrl)}`)
      
      if (!response.data || response.data.status !== 200 || !response.data.data) {
        throw new Error("Server pengunduh sedang sibuk atau konten tidak ditemukan.")
      }

      const mediaList = response.data.data
      if (!mediaList || mediaList.length === 0) {
        throw new Error("Konten tidak ditemukan atau akun di-private.")
      }

      console.log(`Mengirim media Instagram langsung...`)

      for (let mediaUrl of mediaList) {
        if (!mediaUrl) continue

        const isVideo = mediaUrl.includes('.mp4') || mediaUrl.includes('mp4?_nc_cat')

        if (isVideo) {
          await sock.sendMessage(from, { 
            video: { url: mediaUrl }, 
            mimetype: 'video/mp4',
            caption: 'kyah',
            fileName: `instagram_${Date.now()}.mp4`,
            ...helpers.defaultContextInfo()
          }, { quoted: msg })
        } else {
          await sock.sendMessage(from, { 
            image: { url: mediaUrl },
            ...helpers.defaultContextInfo()
          }, { quoted: msg })
        }
      }

      if (helpers.reactSuccess) await helpers.reactSuccess()
    } catch (err) {
      console.error(`\n[!] Instagram Error: ${err.message}`)
      if (helpers.giveLimit) helpers.giveLimit(cost)
      if (helpers.reactError) await helpers.reactError()
      localReply(`Terjadi kesalahan saat mengambil media: ${err.message}`)
    }
    return true
  }
}

module.exports = { handlePlayFeature }
