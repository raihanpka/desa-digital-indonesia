// ==================================================================
// Data tiruan berbentuk sama dengan koleksi KMS dan doc_embeddings.
// Seluruh dokumen bertanda _mock: true dan dibangkitkan dari seed tetap,
// sehingga hasilnya dapat diulang. Jumlah mengikuti Hussaeni (2026).
// Usage: MONGODB_URL=... MONGODB_DB_NAME=... EMBEDDING_PROVIDER=mock \
//        npm run seed:mock
// Setelah itu jalankan npm run ingest:database untuk membuat db_embeddings.
// ==================================================================

import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });

const COUNTS = { innovations: 211, villages: 204, innovators: 229, claimInnovations: 22 };
const DOC_CHUNKS = { "Buku Inovasi IPB (tiruan)": 499, "Profil Desa Petir (tiruan)": 135 };

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = rng(20261215);
const pick = <T,>(a: T[]): T => a[Math.floor(rand() * a.length)];
const many = <T,>(a: T[], n: number): T[] => Array.from({ length: n }, () => pick(a));
const syl = ["ba", "ka", "su", "ra", "mi", "lo", "ta", "ne", "wi", "ja", "pu", "sa", "ge", "do", "li"];
const word = (n = 3) => Array.from({ length: n }, () => pick(syl)).join("");
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

const KATEGORI = ["Pemasaran Agri-Food dan E-Commerce", "Pertanian Cerdas", "Teknologi Cerdas", "Peternakan", "Perikanan", "Energi Terbarukan", "Layanan Desa"];
const PROVINSI = ["Jawa Barat", "Jawa Tengah", "Jawa Timur", "Nusa Tenggara Barat", "Sumatera Utara", "Sulawesi Selatan"];
const POTENSI = ["pertanian padi", "perikanan budidaya", "peternakan sapi", "kehutanan", "perkebunan kopi", "pariwisata alam", "kerajinan"];
const STATUS_INOVASI = ["Dikembangkan", "Siap diterapkan", "Sudah diterapkan"];
const STATUS_KLAIM = ["pending", "verified", "rejected"];
const MODEL_BISNIS = ["Langganan", "Berbayar sekali", "Gratis dengan layanan tambahan"];

async function main() {
  const { ObjectId } = await import("mongodb");
  const { connectToDatabase } = await import("../lib/db/mongodb");
  const { generateEmbeddings } = await import("../lib/ai/rag-utils");
  const db = await connectToDatabase();

  const villages = Array.from({ length: COUNTS.villages }, () => {
    const nama = `Desa ${cap(word())}`;
    return {
      _id: new ObjectId(), userId: new ObjectId(), namaDesa: nama,
      deskripsi: `${nama} berada di ${pick(PROVINSI)} dengan potensi utama ${pick(POTENSI)}.`,
      potensiDesa: many(POTENSI, 2), geografisDesa: pick(["Dataran rendah", "Dataran tinggi", "Pesisir"]),
      jaringan: pick(["4G stabil", "4G terbatas", "Belum ada sinyal di sebagian dusun"]),
      listrik: pick(["PLN 24 jam", "PLN dan genset"]), kategori: pick(["Maju", "Berkembang", "Mandiri"]),
      kesiapanDigital: pick(["Tinggi", "Sedang", "Rendah"]), tahunData: 2025, idm: +(0.5 + rand() * 0.45).toFixed(3),
      lokasi: { provinsi: { label: pick(PROVINSI) }, kabupatenKota: { label: `Kabupaten ${cap(word(2))}` }, kecamatan: { label: `Kecamatan ${cap(word(2))}` }, desaKelurahan: { label: nama } },
      status: "Terverifikasi", _mock: true,
    };
  });
  const innovators = Array.from({ length: COUNTS.innovators }, () => ({
    _id: new ObjectId(), namaInovator: `${cap(word())} ${pick(["Teknologi", "Agro", "Digital", "Mandiri"])}`,
    deskripsi: `Pengembang solusi ${pick(KATEGORI).toLowerCase()} untuk desa.`, kategori: pick(KATEGORI),
    jumlahInovasi: 1 + Math.floor(rand() * 4), tahunDibentuk: 2012 + Math.floor(rand() * 12),
    status: pick(["Aktif", "Terverifikasi"]), targetPengguna: many(["Petani", "Nelayan", "Peternak", "Perangkat desa"], 2),
    modelBisnis: pick(MODEL_BISNIS), desaId: many(villages, 3).map((v) => v._id), _mock: true,
  }));
  const innovations = Array.from({ length: COUNTS.innovations }, () => {
    const inv = pick(innovators);
    return {
      _id: new ObjectId(), namaInovasi: `${cap(word())}${pick(["Ku", "Tani", "Net", "Pro"])}`,
      kategori: pick(KATEGORI), deskripsi: `Aplikasi untuk ${pick(POTENSI)} yang membantu ${pick(["pencatatan", "pemasaran", "pemantauan"])} hasil produksi.`,
      statusInovasi: pick(STATUS_INOVASI), modelBisnis: [pick(MODEL_BISNIS)],
      manfaat: [{ judul: "Efisiensi", deskripsi: `Mengurangi waktu ${pick(["pencatatan", "penjualan", "pelaporan"])}.` }],
      infrastruktur: many(["Internet", "Smartphone", "Listrik"], 2), hargaMinimal: 0, hargaMaksimal: 500000 + Math.floor(rand() * 2000000),
      namaInnovator: inv.namaInovator, tahunDibuat: 2015 + Math.floor(rand() * 10),
      desaId: many(villages, 2).map((v) => v._id), _mock: true,
    };
  });
  const claims = Array.from({ length: COUNTS.claimInnovations }, () => {
    const v = pick(villages), i = pick(innovations);
    return { _id: new ObjectId(), desaId: v._id, namaDesa: v.namaDesa, inovasiId: i._id, namaInovasi: i.namaInovasi, status: pick(STATUS_KLAIM), catatanAdmin: pick(["", "Dokumen lengkap", "Bukti penerapan belum cukup"]), _mock: true };
  });

  for (const [name, docs] of Object.entries({ villages, innovators, innovations, claimInnovations: claims })) {
    await db.collection(name).deleteMany({ _mock: true });
    await db.collection(name).insertMany(docs as any[]);
    console.log(`[seed] ${name}: ${docs.length}`);
  }

  // doc_embeddings: potongan teks tiruan, status production, tanpa PDF.
  const docs = db.collection("doc_embeddings");
  await docs.deleteMany({ _mock: true });
  for (const [source, n] of Object.entries(DOC_CHUNKS)) {
    const batch = [];
    for (let i = 0; i < n; i++) {
      const content = `${pick(KATEGORI)}. ${cap(word())}${pick(["Ku", "Tani", "Net"])} adalah ${pick(["aplikasi", "alat", "layanan"])} untuk ${pick(POTENSI)} di ${pick(PROVINSI)}. Penerapannya ${pick(["menurunkan biaya", "meningkatkan hasil", "mempercepat pelaporan"])} pada tahun ${2019 + Math.floor(rand() * 7)}.`;
      batch.push({ source, content, embedding_vector: await generateEmbeddings(content), status: "production", version: "mock-v1", metadata: { type: "document", page: i + 1, total_pages: n }, createdAt: new Date(), _mock: true });
    }
    await docs.insertMany(batch);
    console.log(`[seed] doc_embeddings ${source}: ${n}`);
  }

  const existing = new Set((await db.listCollections().toArray()).map((c) => c.name));
  if (!existing.has("db_embeddings")) await db.createCollection("db_embeddings");
  const dim = (await generateEmbeddings("dimensi")).length;
  const have = new Set((await db.collection("doc_embeddings").listSearchIndexes().toArray()).map((i: any) => i.name));
  const haveDb = new Set((await db.collection("db_embeddings").listSearchIndexes().toArray()).map((i: any) => i.name));
  if (!have.has("vector_index")) await db.collection("doc_embeddings").createSearchIndex({ name: "vector_index", type: "vectorSearch", definition: { fields: [{ type: "vector", path: "embedding_vector", numDimensions: dim, similarity: "cosine" }] } });
  if (!haveDb.has("vector_index_db")) await db.collection("db_embeddings").createSearchIndex({ name: "vector_index_db", type: "vectorSearch", definition: { fields: [{ type: "vector", path: "embedding_vector", numDimensions: dim, similarity: "cosine" }, { type: "filter", path: "source_collection" }] } });
  console.log(`[seed] indeks vektor dibuat (dim=${dim})`);
  process.exit(0);
}

main().catch((e) => { console.error(e); process.exit(1); });
