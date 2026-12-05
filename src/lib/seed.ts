import type { Role } from './types';

interface SeedUser {
  id: string;
  username: string;
  display_name: string;
  role: Role;
  avatar_url: string | null;
}

interface SeedCollection {
  id: string;
  slug: string;
  title: string;
  description: string;
  location: string;
  taken_on: string;
  created_at: string;
  is_featured: number;
  author: string;
  photos: { file: string; caption: string }[];
}

const USERS: SeedUser[] = [
  {
    id: '11111111-1111-4111-8111-111111111111',
    username: 'kurator',
    display_name: 'Kurator Galeri',
    role: 'admin',
    avatar_url: null,
  },
  {
    id: '22222222-2222-4222-8222-222222222222',
    username: 'ayu',
    display_name: 'Ayu Prameswari',
    role: 'member',
    avatar_url: null,
  },
  {
    id: '33333333-3333-4333-8333-333333333333',
    username: 'bagas',
    display_name: 'Bagas Nugroho',
    role: 'member',
    avatar_url: null,
  },
  {
    id: '44444444-4444-4444-8444-444444444444',
    username: 'citra',
    display_name: 'Citra Halim',
    role: 'member',
    avatar_url: null,
  },
];

const COLLECTIONS: SeedCollection[] = [
  {
    id: 'a1000000-0000-4000-8000-000000000001',
    slug: 'aurora-0340',
    title: 'Aurora, 03.40',
    description:
      'Empat malam di atas lingkar Arktik, menunggu langit bergerak. Tidak ada tripod yang cukup berat untuk angin di titik ini.',
    location: 'Tromsø, Norwegia',
    taken_on: '2026-02-11',
    created_at: '2026-02-18T09:12:00Z',
    is_featured: 1,
    author: '11111111-1111-4111-8111-111111111111',
    photos: [
      { file: 'aurora-1', caption: 'Pita pertama muncul pukul 03.40, hampir tanpa suara.' },
      { file: 'aurora-2', caption: 'Cahaya hijau memudar jadi ungu dalam sebelas detik.' },
      { file: 'aurora-3', caption: 'Fjord membeku, refleksi pecah oleh angin.' },
      { file: 'aurora-4', caption: 'Eksposur 20 detik, ISO 3200, tanpa filter.' },
      { file: 'aurora-5', caption: 'Terakhir terlihat sebelum badai salju menutup langit.' },
    ],
  },
  {
    id: 'a1000000-0000-4000-8000-000000000002',
    slug: 'hutan-kelp',
    title: 'Hutan Kelp',
    description:
      'Diselam pada kedalaman enam meter, cahaya matahari terurai jadi hijau yang tidak pernah saya lihat di darat.',
    location: 'Nusa Penida, Bali',
    taken_on: '2026-01-04',
    created_at: '2026-01-09T14:30:00Z',
    is_featured: 0,
    author: '11111111-1111-4111-8111-111111111111',
    photos: [
      { file: 'kelp-1', caption: 'Kanopi kelp setinggi empat meter.' },
      { file: 'kelp-2', caption: 'Sinar masuk lewat celah permukaan.' },
      { file: 'kelp-3', caption: 'Arus berbalik, semua daun mengarah ke timur.' },
      { file: 'kelp-4', caption: 'Ikan surgeonfish lewat tanpa peduli.' },
      { file: 'kelp-5', caption: 'Sisa udara di lensa port, kedalaman 6,2 m.' },
    ],
  },
  {
    id: 'a1000000-0000-4000-8000-000000000003',
    slug: 'pasir-sumba',
    title: 'Pasir Sumba',
    description:
      'Tiga hari di padang savana selatan, menunggu bayangan jadi panjang. Satu-satunya suara adalah angin dan ternak yang lewat.',
    location: 'Sumba, Nusa Tenggara Timur',
    taken_on: '2025-11-19',
    created_at: '2025-11-27T08:05:00Z',
    is_featured: 0,
    author: '11111111-1111-4111-8111-111111111111',
    photos: [
      { file: 'dune-1', caption: 'Bukit pertama setelah gerbang desa.' },
      { file: 'dune-2', caption: 'Rumput kering, tinggi pinggang.' },
      { file: 'dune-3', caption: 'Jalan tanah menuju pantai, 4 km.' },
      { file: 'dune-4', caption: 'Bayangan pukul 17.20.' },
      { file: 'dune-5', caption: 'Debu yang tidak pernah benar-benar hilang dari lensa.' },
    ],
  },
  {
    id: 'a1000000-0000-4000-8000-000000000004',
    slug: 'pasang-surut',
    title: 'Pasang Surut',
    description:
      'Garis pantai yang sama, difoto setiap pagi selama dua minggu. Perbedaannya lebih besar dari yang saya kira.',
    location: 'Uluwatu, Bali',
    taken_on: '2026-03-02',
    created_at: '2026-03-08T06:45:00Z',
    is_featured: 0,
    author: '11111111-1111-4111-8111-111111111111',
    photos: [
      { file: 'tide-1', caption: 'Hari pertama, surut penuh.' },
      { file: 'tide-2', caption: 'Hari keempat, ombak mulai naik.' },
      { file: 'tide-3', caption: 'Hari ketujuh, karang tertutup.' },
      { file: 'tide-4', caption: 'Hari kesebelas, air setinggi tangga.' },
      { file: 'tide-5', caption: 'Hari terakhir, kembali ke garis awal.' },
    ],
  },
  {
    id: 'a1000000-0000-4000-8000-000000000005',
    slug: 'abu-bromo',
    title: 'Abu Bromo',
    description:
      'Setelah erupsi kecil, seluruh lanskap jadi hitam putih. Tidak ada yang berwarna kecuali matahari terbit.',
    location: 'Bromo, Jawa Timur',
    taken_on: '2025-12-28',
    created_at: '2026-01-02T11:20:00Z',
    is_featured: 0,
    author: '11111111-1111-4111-8111-111111111111',
    photos: [
      { file: 'ash-1', caption: 'Kaldera sebelum matahari terbit.' },
      { file: 'ash-2', caption: 'Abu di jalan setapak, tebal 3 cm.' },
      { file: 'ash-3', caption: 'Batok dari sisi timur, debu menyeberang lautan pasir.' },
      { file: 'ash-4', caption: 'Asap sulfur, arah angin berubah tiap 10 menit.' },
      { file: 'ash-5', caption: 'Turun lewat jalur utara, sendiri.' },
    ],
  },
  {
    id: 'a1000000-0000-4000-8000-000000000006',
    slug: 'signal-neon',
    title: 'Signal / Neon',
    description:
      'Jakarta pukul dua pagi, difoto dari atap parkiran. Semua warna di sini berasal dari lampu, bukan langit.',
    location: 'Jakarta',
    taken_on: '2026-04-17',
    created_at: '2026-04-21T19:00:00Z',
    is_featured: 0,
    author: '11111111-1111-4111-8111-111111111111',
    photos: [
      { file: 'signal-1', caption: 'Papan reklame mati, tinggal glow-nya.' },
      { file: 'signal-2', caption: 'Hujan pertama setelah tiga minggu kering.' },
      { file: 'signal-3', caption: 'Refleksi di genangan, f/1.8.' },
      { file: 'signal-4', caption: 'Lampu lalu lintas yang tidak pernah hijau.' },
      { file: 'signal-5', caption: 'Atap ke-7, 02.14.' },
    ],
  },
];

const COMMENTS: { collection: string; user: string; body: string; at: string }[] = [
  {
    collection: 'a1000000-0000-4000-8000-000000000001',
    user: '22222222-2222-4222-8222-222222222222',
    body: 'Foto ketiga itu refleksinya pecah karena angin, kan? Bagus justru.',
    at: '2026-02-19T04:12:00Z',
  },
  {
    collection: 'a1000000-0000-4000-8000-000000000001',
    user: '11111111-1111-4111-8111-111111111111',
    body: 'Betul. Saya coba 8 detik dan hasilnya terlalu bersih, jadi balik ke 20 detik.',
    at: '2026-02-19T07:40:00Z',
  },
  {
    collection: 'a1000000-0000-4000-8000-000000000002',
    user: '33333333-3333-4333-8333-333333333333',
    body: 'Kelp di Nusa Penida masih sepadat ini? Terakhir saya ke sana 2023, sudah mulai tipis.',
    at: '2026-01-10T10:02:00Z',
  },
  {
    collection: 'a1000000-0000-4000-8000-000000000004',
    user: '44444444-4444-4444-8444-444444444444',
    body: 'Ide dua minggu di titik yang sama itu sederhana tapi hasilnya beda banget. Mau coba.',
    at: '2026-03-09T13:25:00Z',
  },
];

const LIKES: [string, string][] = [
  ['22222222-2222-4222-8222-222222222222', 'a1000000-0000-4000-8000-000000000001'],
  ['33333333-3333-4333-8333-333333333333', 'a1000000-0000-4000-8000-000000000001'],
  ['44444444-4444-4444-8444-444444444444', 'a1000000-0000-4000-8000-000000000001'],
  ['22222222-2222-4222-8222-222222222222', 'a1000000-0000-4000-8000-000000000002'],
  ['33333333-3333-4333-8333-333333333333', 'a1000000-0000-4000-8000-000000000004'],
  ['44444444-4444-4444-8444-444444444444', 'a1000000-0000-4000-8000-000000000006'],
  ['22222222-2222-4222-8222-222222222222', 'a1000000-0000-4000-8000-000000000006'],
];

const FAVORITES: [string, string][] = [
  ['22222222-2222-4222-8222-222222222222', 'a1000000-0000-4000-8000-000000000001'],
  ['22222222-2222-4222-8222-222222222222', 'a1000000-0000-4000-8000-000000000004'],
  ['33333333-3333-4333-8333-333333333333', 'a1000000-0000-4000-8000-000000000002'],
  ['44444444-4444-4444-8444-444444444444', 'a1000000-0000-4000-8000-000000000001'],
];

const VIEWS: [string, number][] = [
  ['a1000000-0000-4000-8000-000000000001', 1842],
  ['a1000000-0000-4000-8000-000000000002', 967],
  ['a1000000-0000-4000-8000-000000000003', 431],
  ['a1000000-0000-4000-8000-000000000004', 1204],
  ['a1000000-0000-4000-8000-000000000005', 688],
  ['a1000000-0000-4000-8000-000000000006', 2310],
];

export async function seedDatabase(db: D1Database): Promise<void> {
  const stmts: D1PreparedStatement[] = [];

  for (const u of USERS) {
    stmts.push(
      db
        .prepare(
          `INSERT OR IGNORE INTO profiles (id, username, display_name, avatar_url, role, created_at)
           VALUES (?, ?, ?, ?, ?, '2025-10-01T00:00:00Z')`
        )
        .bind(u.id, u.username, u.display_name, u.avatar_url, u.role)
    );
  }

  for (const c of COLLECTIONS) {
    stmts.push(
      db
        .prepare(
          `INSERT OR IGNORE INTO collections (id, slug, title, description, cover_url, location, taken_on, status, visibility, is_featured, created_by, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'published', 'public', ?, ?, ?, ?)`
        )
        .bind(
          c.id,
          c.slug,
          c.title,
          c.description,
          `/seed/${c.photos[0].file}.jpg`,
          c.location,
          c.taken_on,
          c.is_featured,
          c.author,
          c.created_at,
          c.created_at
        )
    );

    c.photos.forEach((photo, index) => {
      // Deterministic per (collection, position). Deriving this from a truncated
      // collection id made every collection's first photo collide on the primary key.
      const id = `${c.id}-p${String(index + 1).padStart(2, '0')}`;
      stmts.push(
        db
          .prepare(
            `INSERT OR IGNORE INTO photos (id, collection_id, url, thumb_url, caption, width, height, sort_order, created_at)
             VALUES (?, ?, ?, ?, ?, 1200, 1500, ?, ?)`
          )
          .bind(
            id,
            c.id,
            `/seed/${photo.file}.jpg`,
            `/seed/${photo.file}-thumb.jpg`,
            photo.caption,
            index,
            c.created_at
          )
      );
    });
  }

  COMMENTS.forEach((comment, index) => {
    stmts.push(
      db
        .prepare(
          `INSERT OR IGNORE INTO comments (id, collection_id, user_id, body, parent_id, created_at)
           VALUES (?, ?, ?, ?, NULL, ?)`
        )
        .bind(`b1000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`, comment.collection, comment.user, comment.body, comment.at)
    );
  });

  for (const [user, collection] of LIKES) {
    stmts.push(
      db.prepare('INSERT OR IGNORE INTO likes (user_id, collection_id) VALUES (?, ?)').bind(user, collection)
    );
  }

  for (const [user, collection] of FAVORITES) {
    stmts.push(
      db.prepare('INSERT OR IGNORE INTO favorites (user_id, collection_id) VALUES (?, ?)').bind(user, collection)
    );
  }

  for (const [collection, count] of VIEWS) {
    stmts.push(db.prepare('INSERT OR IGNORE INTO views (collection_id, count) VALUES (?, ?)').bind(collection, count));
  }

  await db.batch(stmts);
}