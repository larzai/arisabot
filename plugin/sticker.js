const config = require("../config.js")
const Func = require("./function.js") 

const fs = require("fs")
const Crypto = require("crypto")
const ff = require("fluent-ffmpeg")
const webp = require("node-webpmux")
const path = require("path")

async function imageToWebp(media) {
   const tmpFileOut = path.join(process.cwd(), "temp", `${Crypto.randomBytes(6).readUIntLE(0, 6).toString(36)}.webp`)
   const tmpFileIn = path.join(process.cwd(), "temp", `${Crypto.randomBytes(6).readUIntLE(0, 6).toString(36)}.jpg`)

   fs.writeFileSync(tmpFileIn, media)

   await new Promise((resolve, reject) => {
      ff(tmpFileIn)
         .on("error", reject)
         .on("end", () => resolve(true))
         .addOutputOptions([
            "-vcodec",
            "libwebp",
            "-vf",
            "scale='min(320,iw)':min'(320,ih)':force_original_aspect_ratio=decrease,fps=15, pad=320:320:-1:-1:color=white@0.0, split [a][b]; [a] palettegen=reserve_transparent=on:transparency_color=ffffff [p]; [b][p] paletteuse"
         ])
         .toFormat("webp")
         .save(tmpFileOut)
   })

   const buff = fs.readFileSync(tmpFileOut)
   if (fs.existsSync(tmpFileOut)) fs.unlinkSync(tmpFileOut)
   if (fs.existsSync(tmpFileIn)) fs.unlinkSync(tmpFileIn)
   return buff
}

async function videoToWebp(media) {
   const tmpFileOut = path.join(process.cwd(), "temp", `${Crypto.randomBytes(6).readUIntLE(0, 6).toString(36)}.webp`)
   const tmpFileIn = path.join(process.cwd(), "temp", `${Crypto.randomBytes(6).readUIntLE(0, 6).toString(36)}.mp4`)

   fs.writeFileSync(tmpFileIn, media)

   await new Promise((resolve, reject) => {
      ff(tmpFileIn)
         .on("error", reject)
         .on("end", () => resolve(true))
         .addOutputOptions([
            '-vcodec', 'libwebp',
            '-vf', "scale=320:320:force_original_aspect_ratio=decrease,fps=12,pad=320:320:-1:-1:color=white@0.0",
            '-loop', '0',
            '-ss', '00:00:00.0',
            '-t', '00:00:06.0', // Batasi rendering ffmpeg maksimal hingga 6-7 detik saja
            '-preset', 'default',
            '-an',
            '-vsync', '0'
         ])
         .toFormat("webp")
         .save(tmpFileOut)
   })

   const buff = fs.readFileSync(tmpFileOut)
   if (fs.existsSync(tmpFileOut)) fs.unlinkSync(tmpFileOut)
   if (fs.existsSync(tmpFileIn)) fs.unlinkSync(tmpFileIn)
   return buff
}

async function writeExif(media, metadata) {
   let wMedia = /webp/.test(media.mimetype) ? media.data : /image/.test(media.mimetype) ? await imageToWebp(media.data) : /video/.test(media.mimetype) ? await videoToWebp(media.data) : ""
   const tmpFileOut = path.join(process.cwd(), "temp", `${Crypto.randomBytes(6).readUIntLE(0, 6).toString(36)}.webp`)
   const tmpFileIn = path.join(process.cwd(), "temp", `${Crypto.randomBytes(6).readUIntLE(0, 6).toString(30)}.webp`)
   fs.writeFileSync(tmpFileIn, wMedia)
   if (Object.keys(metadata).length != 0 || (config?.Exif && Object.keys(config.Exif).length != 0)) {
      const img = new webp.Image()
      let opt = { packId: metadata?.packId ? metadata.packId : config?.Exif?.packId, packName: metadata?.packName ? metadata.packName : '', packPublish: metadata?.packPublish ? metadata.packPublish : '', packEmail: metadata?.packEmail ? metadata.packEmail : config?.Exif?.packEmail, packWebsite: metadata?.packWebsite ? metadata.packWebsite : config?.Exif?.packWebsite, androidApp: metadata?.androidApp ? metadata.androidApp : config?.Exif?.androidApp, iOSApp: metadata?.iOSApp ? metadata.iOSApp : config?.Exif?.iOSApp, emojis: metadata?.emojis ? metadata.emojis : config?.Exif?.emojis, isAvatar: metadata?.isAvatar ? metadata.isAvatar : config?.Exif?.isAvatar }
      const json = { "sticker-pack-id": opt.packId, "sticker-pack-name": opt.packName, "sticker-pack-publisher": opt.packPublish, "sticker-pack-publisher-email": opt.packEmail, "sticker-pack-publisher-website": opt.packWebsite, "android-app-store-link": opt.androidApp, "ios-app-store-link": opt.iOSApp, "emojis": opt.emojis, "is-avatar-sticker": opt.isAvatar }
      const exifAttr = Buffer.from([0x49, 0x49, 0x2A, 0x00, 0x08, 0x00, 0x00, 0x00, 0x01, 0x00, 0x41, 0x57, 0x07, 0x00, 0x00, 0x00, 0x00, 0x00, 0x16, 0x00, 0x00, 0x00])
      const jsonBuff = Buffer.from(JSON.stringify(json), "utf-8")
      const exif = Buffer.concat([exifAttr, jsonBuff])
      exif.writeUIntLE(jsonBuff.length, 14, 4)
      await img.load(tmpFileIn)
      if (fs.existsSync(tmpFileIn)) fs.unlinkSync(tmpFileIn)
      img.exif = exif
      await img.save(tmpFileOut)
      return tmpFileOut
   }
}

function webp2mp4File(source) {
   return new Promise(async (resolve, reject) => {
      try {
         const form = new Func.FormData()
         let isUrl = typeof source === 'string' && /https?:\/\//.test(source)
         
         form.append('new-image-url', isUrl ? source : "")
         form.append('new-image', isUrl ? "" : source, Date.now() + "-image.webp")

         // Minta ke domain utama ezgif.com langsung biar gak mental server uploadnya
         const { data: uploadData } = await Func.axios({
            method: 'post',
            url: 'https://ezgif.com/webp-to-mp4',
            data: form,
            headers: {
               'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
               ...form.getHeaders() // Ini krusial buat ngebawa property boundary form-data yang pas
            }
         })

         const $upload = Func.cheerio.load(uploadData)
         const file = $upload('input[name="file"]').attr('value')
         const token = $upload('input[name="token"]').attr('value')

         if (!file) {
            return reject(new Error("Gagal mengupload stiker ke server konverter (File Not Found)"))
         }

         const bodyFormConvert = new Func.FormData()
         bodyFormConvert.append('file', file)
         bodyFormConvert.append('token', token || '')
         bodyFormConvert.append('convert', "Convert WebP to MP4!")

         // Step 2: Request proses konversi ke MP4
         const { data: convertData } = await Func.axios({
            method: 'post',
            url: 'https://ezgif.com/webp-to-mp4/' + file,
            data: bodyFormConvert,
            headers: {
               'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
               ...bodyFormConvert.getHeaders()
            }
         })

         const $convert = Func.cheerio.load(convertData)
         let videoSrc = $convert('div#output > p.outfile > video > source').attr('src') || $convert('video source').attr('src')

         if (!videoSrc) {
            return reject(new Error("Gagal mendapatkan selector video hasil konversi"))
         }

         if (videoSrc.startsWith('//')) {
            videoSrc = 'https:' + videoSrc
         } else if (!videoSrc.startsWith('http')) {
            videoSrc = 'https://ezgif.com' + videoSrc
         }

         resolve(videoSrc)
      } catch (e) {
         reject(e)
      }
   })
}



module.exports = { imageToWebp, videoToWebp, writeExif, webp2mp4File }
