const fs = require('fs')
const path = require('path') 
const axios = require("axios");

async function handleHelpFeature(sock, msg, from, rawSenderJid, cmd, args, localReply, ctx, helpers = {}) {
  
  const prefixesHelp = ["?", "¿"]
  const prefixHelp = prefixesHelp.find((p) => ctx.textRaw.startsWith(p))
  const isPrefixHelp = !!prefixHelp
  
  if (!isPrefixHelp) return
  
  const textHelp = isPrefixHelp ? ctx.textRaw.slice(prefixHelp.length).trim() : ctx.textRaw.trim()
  const cmdHelp = isPrefixHelp ? textHelp.split(' ')[0].toLowerCase() : ''
  const argsHelp = isPrefixHelp ? textHelp.slice(textHelp.split(' ')[0].length).trim() : ctx.textRaw.trim()
  
  switch(cmdHelp) {
    case "menu":
      localReply("Ketik .menu untuk menampilkan fitur menu dari Arisa.")
      break
    
    case "word":
      localReply(`word" digunakan untuk suatu kata, kalimat, paragraf, atau sejenisnya.\nContoh penggunaan:\n.word <command> <variable> <text>\n\n<command> saat ini hanya tersedia search, dimana mencari sebuah kata yang berada pada <text>.\n\n<variable> adalah sebuah kata yang ingin anda cari dan tidak bisa menggunakan spasi.\n\n<text> adalah teks bebas sebagai target pencarian, di mana anda bebas menuliskan apa saja termasuk menggunakan spasi atau simbol.\n\nContoh Penggunaan:\n.word search anda halo semuanya apa kabar anda hari ini\n\nArisa akan mencari kata "anda" pada teks tersebut secara presisi, lalu memberikan informasi posisi baris dan urutan karakter (indeks) dari kata yang dicari. Sebagai contoh, pada kata "abcd", huruf "d" berada pada urutan atau posisi ke-4.`)
      break
    
    
    case "gm":
      localReply(`"gm" (Group Management) digunakan untuk mempermudah pengelolaan informasi grup (seperti aturan, syarat, atau deskripsi) agar Anda tidak perlu mencari dokumen secara manual yang memakan waktu.\n\nFormat penggunaan:\n.gm <command> <variable> <text>\n\n<command>:\n- add : Untuk menambahkan informasi baru.\n- edit : Untuk mengubah informasi yang sudah ada.\n- delete : Untuk menghapus informasi (khusus perintah delete, Anda tidak perlu mengisi bagian <text>).\n\n<variable> adalah nama label/kategori informasi yang ingin disimpan. Penulisan bebas selama tidak menggunakan spasi (karakter penghubung seperti "-" atau "_" diperbolehkan).\n\n<text> adalah isi informasi yang ingin disimpan secara bebas. Anda juga bisa menggunakan placeholder #{tag}# di dalam teks agar Arisa otomatis menautkan/tag user yang memicu perintah.\n\nContoh Penggunaan:\n.gm add tentang Hai #{tag}# Tentang grup ini adalah tempat berkumpul dan berdiskusi kreatif.\n\nLalu ketik:\n.g tentang\n\nDan lihat hasilnya.`)
      break
      
    case "g":
      localReply(`"g" digunakan untuk memanggil informasi grup yang sebelumnya telah disimpan melalui manajemen grup (.gm).\n\nFormat penggunaan:\n.g <variable>\n\nSaat Anda mengetik perintah ini (misalnya ".g aturan"), Arisa akan langsung mengirimkan teks aturan yang sesuai dengan data grup Anda, lengkap dengan informasi siapa yang terakhir kali mengeditnya serta kapan waktu pembaruan tersebut dilakukan.\n\nJika Anda bingung atau lupa label apa saja yang sudah terdaftar, Anda bisa mengetik:\n.g list\n\nPerintah ".g list" ini sudah tersedia secara _default_ untuk menampilkan seluruh daftar variabel yang aktif di grup ini (misalnya: aturan, tentang, atau link). Setelah mengetahuinya, Anda tinggal mengetik ".g <nama_variabel>" untuk mendapatkan informasinya.`)
      break
    
    case "s":
    case "sticker":
    case "stiker":
      localReply(`"stiker" (atau .s / .sticker) digunakan untuk mengubah gambar atau video menjadi stiker.\n\nFormat penggunaan:\nKirim atau balas (reply) media dengan perintah .s, .stiker, atau .sticker\n\nKetentuan:\n- Jika menggunakan video, durasi maksimal adalah 7 detik.\n- Setiap pembuatan stiker akan mengonsumsi 5 limit (🎟5).\n\nContoh penggunaan: Balas sebuah foto lalu ketik .s`)
      break
    
    case "getsticker":
    case "getstiker":
      localReply(`"getstiker" (atau .getsticker) digunakan untuk mengubah kembali sebuah stiker menjadi bentuk media aslinya.\n\nFormat penggunaan:\nBalas (reply) pada stiker yang ingin diubah dengan mengetik .getstiker atau .getsticker\n\nFungsi:\n- Stiker biasa/statis akan diubah menjadi gambar (foto).\n- Stiker bergerak/animasi akan diubah menjadi video.\n- Setiap penggunaan perintah ini akan mengonsumsi 5 limit (🎟5).`)
      break
    
    case "report":
      localReply(`"report" digunakan untuk mengirimkan laporan, pesan, kendala, atau saran langsung kepada admin Arisa.\n\nFormat penggunaan:\n.report <text>\n\nContoh:\n.report Fitur .stiker eror saat mengirim video berdurasi 5 detik.\n\nCatatan: Pesan Anda akan langsung diteruskan ke pihak admin (bukan owner) untuk segera ditindaklanjuti. Harap gunakan fitur ini dengan bijak.`)
      break
    
    case "buypremium":
      localReply(`"buypremium" digunakan untuk melakukan pembelian atau upgrade akun Anda ke status Premium.\n\nFormat penggunaan:\n.buypremium\n\nDengan menjadi pengguna Premium, Anda akan mendapatkan akses ke fitur-fitur eksklusif, batas limit yang lebih besar, dan prioritas penggunaan Arisa. Silakan ikuti instruksi pembayaran yang muncul setelah mengetik perintah ini.`)
      break
    
    case "buypro":
      localReply(`"buypro" digunakan untuk melakukan pembelian atau upgrade akun Anda ke tingkatan tertinggi, yaitu status Pro.\n\nFormat penggunaan:\n.buypro\n\nFitur Pro memberikan akses penuh tanpa batas ke seluruh sistem Arisa, performa yang lebih cepat, serta keuntungan khusus lainnya di atas tier Premium.`)
      break
    
    case "cek-account":
      localReply(`"cek-account" digunakan untuk memeriksa detail dan status informasi akun Anda.\n\nFormat penggunaan:\n.cek-account\n\nSyarat Ketentuan:\nPerintah ini hanya dapat berfungsi dan digunakan jika Anda sudah mengaitkan (link) akun KanalisaID Anda dengan nomor WhatsApp yang sedang digunakan saat ini.`)
      break
    
    case "adminonly":
    case "onlyadmin":
      localReply(`"adminonly" adalah fitur moderasi grup untuk membatasi hak akses penggunaan Arisa.\n\nFormat penggunaan:\n.adminonly on/off\n\nFungsi:\n- jika diatur ke "on", maka Arisa Arisa hanya akan merespons perintah yang dikirimkan oleh Admin grup. Anggota (member) biasa tidak akan bisa menggunakan Arisa.\n- Jika diatur ke "off", Arisa kembali bisa digunakan oleh seluruh anggota grup.\n\nCatatan: Perintah ini hanya bisa diaktifkan di dalam grup dan hanya boleh dieksekusi oleh admin grup tersebut.`)
      break
    
    case "antiraid":
      localReply(`"antiraid" adalah fitur keamanan tingkat tinggi untuk melindungi grup dari tindakan Raid atau upaya kudeta, seperti pengeluaran anggota secara massal (mass kick) atau pencopotan jabatan admin secara sepihak.\n\nFormat penggunaan:\n.antiraid on/off\n\nCara Kerja & Sistem Perlindungan:\n1. Benteng Keamanan: Jika terdeteksi adanya pengeluaran anggota secara massal, Arisa akan otomatis mencopot jabatan (demote) seluruh admin grup dan hanya menyisakan Owner (pemilik) grup serta Arisa sendiri. Setelah situasi aman, Arisa akan otomatis memasukkan kembali seluruh anggota yang sebelumnya telah dikeluarkan.\n2. Proteksi Admin Arisa: Jika Arisa tiba-tiba diberhentikan (demote) dari jabatan admin oleh oknum tertentu, Arisa akan langsung mengirimkan peringatan darurat secara pribadi (PC/Spam Chat) kepada para admin grup untuk memberitahukan bahwa sedang terjadi aktivitas Raid/kudeta.\n\nCatatan: Fitur ini hanya dapat diaktifkan di dalam grup dan wajib dijalankan oleh admin atau pemilik grup. Pastikan Arisa selalu memiliki hak akses sebagai admin agar perlindungan ini berfungsi maksimal.`)
      break
    
    
  }
}

module.exports = { handleHelpFeature }
