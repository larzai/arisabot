const axios = require("axios");

const wiki = axios.create({
  headers: {
    "User-Agent": "ArisaBot/1.0 (https://github.com/username/arisa)"
  }
});

/**
 * Fungsi untuk mengekstrak subjek inti dari sebuah pertanyaan.
 * Menghapus kata tanya dan menyisakan topik utama agar dipahami mesin pencari Wikipedia.
 */
function extractCoreSubject(query) {
  let clean = query.toLowerCase()
    .replace(/[^\w\s]/g, "") // Hapus tanda baca seperti "?"
    .trim();

  // Daftar kata tanya / stop words yang sering merusak indeks pencarian Wikipedia
  const stopWords = [
    "kapan", "apa", "siapa", "di mana", "dimana", "mengapa", "kenapa", "bagaimana",
    "berapakah", "apakah", "siapakah", "kapankah", "yang", "adalah", "ialah", "itu"
  ];

  // Pisahkan per kata, buang kata tanya di awal/tengah kalimat
  let words = clean.split(/\s+/).filter(word => !stopWords.includes(word));

  // Jika setelah difilter masih ada kata tersisa, gabungkan kembali
  return words.length > 0 ? words.join(" ") : clean;
}

async function wikipedia(query) {
  try {
    // Jalankan pembersihan subjek inti
    const coreSubject = extractCoreSubject(query);
    
    // Gunakan opensearch dengan subjek inti yang sudah bersih
    const openSearchUrl = `https://id.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(coreSubject)}&limit=3&namespace=0&format=json`;
    const { data: openSearchRes } = await wiki.get(openSearchUrl);
    
    let title = "";

    if (openSearchRes && openSearchRes[1] && openSearchRes[1].length > 0) {
      // Cari judul yang paling berbobot (menghindari halaman film/disambiguasi jika ada opsi lain)
      const candidates = openSearchRes[1];
      title = candidates.find(t => !t.includes("(film)") && !t.includes("(disambiguasi)")) || candidates[0];
    } else {
      // Fallback 1: Gunakan pencarian teks biasa jika opensearch nihil
      const searchUrl = `https://id.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(coreSubject)}&format=json`;
      const { data: search } = await wiki.get(searchUrl);

      if (!search.query.search.length) return null;
      
      const candidates = search.query.search;
      const bestMatch = candidates.find(c => !c.title.includes("(film)")) || candidates[0];
      title = bestMatch.title;
    }

    // Ambil ringkasan konten dari judul terbaik yang didapatkan
    const summaryUrl = `https://id.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`;
    const { data } = await wiki.get(summaryUrl);

    // Validasi konten
    if (!data.extract || data.type === "disambiguation") return null;

    return `📚 Wikipedia\n\n${data.extract}\n\n🔗 ${data.content_urls.desktop.page}`;
  } catch (e) {
    console.log("Wikipedia Error:", e.response?.status || e.message);
    return null;
  }
}

async function searxng(query) {
  try {
    const url = `https://searx.be/search?q=${encodeURIComponent(query)}&format=json`;
    const { data } = await axios.get(url);

    if (!data.results || data.results.length === 0) return null;

    const hasil = data.results[0];
    return `🌐 Hasil Pencarian\n\n${hasil.title}\n\n${hasil.content}\n\n🔗 ${hasil.url}`;
  } catch (e) {
    console.log("SearXNG Error:", e.message);
    return null;
  }
}

async function searchWikipedia(query) {
  // Coba cari di Wikipedia menggunakan ekstraksi subjek inti
  let hasil = await wikipedia(query);

  // Jika Wikipedia gagal/tidak akurat, lempar ke SearXNG dengan query utuh (SearXNG pintar baca kalimat tanya)
  if (!hasil) {
    hasil = await searxng(query);
  }

  if (!hasil) {
    hasil = "Maaf, informasi tidak ditemukan.";
  }

  return hasil;
}

module.exports = searchWikipedia;
