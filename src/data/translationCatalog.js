// Languages officially supported by Google Ads program
export const SUPPORTED_LANGUAGES = [
  { label: "Ghana (EN)", code: "en", native: "English (Ghana)", flag: "🇬🇭" },
  { label: "Global (EN)", code: "en", native: "English (Global)", flag: "🌍" },
  { label: "United Kingdom (EN)", code: "en", native: "English (UK)", flag: "🇬🇧" },
  { label: "United States (EN)", code: "en", native: "English (US)", flag: "🇺🇸" },
  { label: "Français (FR)", code: "fr", native: "Français", flag: "🇫🇷" },
  { label: "Español (ES)", code: "es", native: "Español", flag: "🇪🇸" },
  { label: "Português (PT)", code: "pt", native: "Português", flag: "🇵🇹" },
  { label: "Deutsch (DE)", code: "de", native: "Deutsch", flag: "🇩🇪" },
  { label: "Italiano (IT)", code: "it", native: "Italiano", flag: "🇮🇹" },
  { label: "Nederlands (NL)", code: "nl", native: "Nederlands", flag: "🇳🇱" },
  { label: "Polski (PL)", code: "pl", native: "Polski", flag: "🇵🇱" },
  { label: "Русский (RU)", code: "ru", native: "Русский", flag: "🇷🇺" },
  { label: "Türkçe (TR)", code: "tr", native: "Türkçe", flag: "🇹🇷" },
  { label: "العربية (AR)", code: "ar", native: "العربية", flag: "🇸🇦" },
  { label: "हिन्दी (HI)", code: "hi", native: "हिन्दी", flag: "🇮🇳" },
  { label: "বাংলা (BN)", code: "bn", native: "বাংলা", flag: "🇧🇩" },
  { label: "اردو (UR)", code: "ur", native: "اردو", flag: "🇵🇰" },
  { label: "Bahasa Indonesia (ID)", code: "id", native: "Bahasa Indonesia", flag: "🇮🇩" },
  { label: "Bahasa Melayu (MS)", code: "ms", native: "Bahasa Melayu", flag: "🇲🇾" },
  { label: "Tiếng Việt (VI)", code: "vi", native: "Tiếng Việt", flag: "🇻🇳" },
  { label: "ไทย (TH)", code: "th", native: "ไทย", flag: "🇹🇭" },
  { label: "日本語 (JA)", code: "ja", native: "日本語", flag: "🇯🇵" },
  { label: "한국어 (KO)", code: "ko", native: "한국어", flag: "🇰🇷" },
  { label: "中文 (简体) (ZH-CN)", code: "zh-CN", native: "简体中文", flag: "🇨🇳" },
  { label: "中文 (繁體) (ZH-TW)", code: "zh-TW", native: "繁體中文", flag: "🇹🇼" },
];

export const LANGUAGES = SUPPORTED_LANGUAGES.map((item) => item.label);

const LABEL_TO_CODE = new Map(
  SUPPORTED_LANGUAGES.map((item) => [item.label.toLowerCase(), item.code])
);
const VALID_LABELS = new Set(SUPPORTED_LANGUAGES.map((item) => item.label));

export function normalizeLanguageLabel(languageLabel = "Ghana (EN)") {
  const raw = String(languageLabel || "").trim();
  if (VALID_LABELS.has(raw)) return raw;
  if (raw === "中文 (ZH)") return "中文 (简体) (ZH-CN)";
  return "Ghana (EN)";
}

export function getLanguageCode(languageLabel = "Ghana (EN)") {
  const normalized = normalizeLanguageLabel(languageLabel);
  const clean = normalized.toLowerCase();
  if (LABEL_TO_CODE.has(clean)) return LABEL_TO_CODE.get(clean) || "en";
  if (clean.includes("(fr)") || clean.includes("français")) return "fr";
  if (clean.includes("(es)") || clean.includes("español")) return "es";
  if (clean.includes("(pt)") || clean.includes("portugu")) return "pt";
  if (clean.includes("(de)") || clean.includes("deutsch")) return "de";
  if (clean.includes("(it)") || clean.includes("italiano")) return "it";
  if (clean.includes("(nl)") || clean.includes("nederlands")) return "nl";
  if (clean.includes("(pl)") || clean.includes("polski")) return "pl";
  if (clean.includes("(ru)") || clean.includes("русск")) return "ru";
  if (clean.includes("(tr)") || clean.includes("türk")) return "tr";
  if (clean.includes("(ar)") || clean.includes("العربية")) return "ar";
  if (clean.includes("(hi)") || clean.includes("हिन्दी")) return "hi";
  if (clean.includes("(bn)") || clean.includes("বাংলা")) return "bn";
  if (clean.includes("(ur)") || clean.includes("اردو")) return "ur";
  if (clean.includes("(id)") || clean.includes("indonesia")) return "id";
  if (clean.includes("(ms)") || clean.includes("melayu")) return "ms";
  if (clean.includes("(vi)") || clean.includes("tiếng việt")) return "vi";
  if (clean.includes("(th)") || clean.includes("ไทย")) return "th";
  if (clean.includes("(ja)") || clean.includes("日本")) return "ja";
  if (clean.includes("(ko)") || clean.includes("한국")) return "ko";
  if (clean.includes("zh-tw") || clean.includes("繁體")) return "zh-TW";
  if (clean.includes("zh") || clean.includes("中文")) return "zh-CN";
  return "en";
}

// Complete UI + Menu + Header Style + Match Center + Profile + Settings + Auth dictionary
const PHRASE_TABLE = {
  "My Football News": {
    fr: "My Football News", es: "My Football News", pt: "My Football News", de: "My Football News",
    it: "My Football News", nl: "My Football News", pl: "My Football News", ru: "My Football News",
    tr: "My Football News", ar: "أخبار كرة القدم", hi: "माई फ़ुटबॉल न्यूज़", bn: "মাই ফুটবল নিউজ",
    ur: "مائی فٹبال نیوز", id: "My Football News", ms: "My Football News", vi: "My Football News",
    th: "My Football News", ja: "マイフットボールニュース", ko: "마이 풋볼 뉴스",
    "zh-CN": "我的足球新闻", "zh-TW": "我的足球新聞",
  },
  "News": {
    fr: "Actualités", es: "Noticias", pt: "Notícias", de: "Nachrichten",
    it: "Notizie", nl: "Nieuws", pl: "Wiadomości", ru: "Новости",
    tr: "Haberler", ar: "الأخبار", hi: "समाचार", bn: "সংবাদ",
    ur: "خبریں", id: "Berita", ms: "Berita", vi: "Tin tức",
    th: "ข่าว", ja: "ニュース", ko: "뉴스",
    "zh-CN": "新闻", "zh-TW": "新聞",
  },
  "Matches": {
    fr: "Matchs", es: "Partidos", pt: "Jogos", de: "Spiele",
    it: "Partite", nl: "Wedstrijden", pl: "Mecze", ru: "Матчи",
    tr: "Maçlar", ar: "المباريات", hi: "मैच", bn: "ম্যাচ",
    ur: "میچز", id: "Pertandingan", ms: "Perlawanan", vi: "Trận đấu",
    th: "การแข่งขัน", ja: "試合", ko: "경기",
    "zh-CN": "比赛", "zh-TW": "比賽",
  },
  "Following": {
    fr: "Abonnements", es: "Siguiendo", pt: "Seguindo", de: "Folge ich",
    it: "Seguiti", nl: "Volgend", pl: "Obserwowane", ru: "Подписки",
    tr: "Takip Edilen", ar: "المتابعة", hi: "फ़ॉलोइंग", bn: "অনুসরণ",
    ur: "فالوونگ", id: "Mengikuti", ms: "Mengikuti", vi: "Đang theo dõi",
    th: "กำลังติดตาม", ja: "フォロー中", ko: "팔로잉",
    "zh-CN": "关注", "zh-TW": "關注",
  },
  "Play": {
    fr: "Vidéos", es: "Videos", pt: "Vídeos", de: "Videos",
    it: "Video", nl: "Video's", pl: "Wideo", ru: "Видео",
    tr: "Video", ar: "فيديو", hi: "वीडियो", bn: "ভিডিও",
    ur: "ویڈیوز", id: "Putar", ms: "Video", vi: "Video",
    th: "วิดีโอ", ja: "動画", ko: "영상",
    "zh-CN": "视频", "zh-TW": "影片",
  },
  "Stats": {
    fr: "Stats", es: "Estadísticas", pt: "Estatísticas", de: "Statistiken",
    it: "Statistiche", nl: "Statistieken", pl: "Statystyki", ru: "Статистика",
    tr: "İstatistik", ar: "الإحصائيات", hi: "आंकड़े", bn: "পরিসংখ্যান",
    ur: "اعدادوشمار", id: "Statistik", ms: "Statistik", vi: "Thống kê",
    th: "สถิติ", ja: "スタッツ", ko: "통계",
    "zh-CN": "数据", "zh-TW": "數據",
  },
  "Headline": {
    fr: "À la une", es: "Titulares", pt: "Destaques", de: "Schlagzeilen",
    it: "In primo piano", nl: "Hoofdlijnen", pl: "Nagłówki", ru: "Главное",
    tr: "Manşetler", ar: "العناوين", hi: "सुर्खियां", bn: "শিরোনাম",
    ur: "شہ سرخیاں", id: "Berita Utama", ms: "Tajuk Utama", vi: "Tiêu điểm",
    th: "พาดหัวข่าว", ja: "ヘッドライン", ko: "헤드라인",
    "zh-CN": "头条", "zh-TW": "頭條",
  },
  "Hot": {
    fr: "Tendance", es: "Popular", pt: "Em alta", de: "Heiß",
    it: "Popolari", nl: "Populair", pl: "Gorące", ru: "Горячее",
    tr: "Popüler", ar: "رائج", hi: "चर्चित", bn: "জনপ্রিয়",
    ur: "مقبول", id: "Populer", ms: "Hangat", vi: "Nổi bật",
    th: "ยอดนิยม", ja: "注目", ko: "인기",
    "zh-CN": "热门", "zh-TW": "熱門",
  },
  "Local": {
    fr: "Local", es: "Local", pt: "Local", de: "Lokal",
    it: "Locale", nl: "Lokaal", pl: "Lokalne", ru: "Местные",
    tr: "Yerel", ar: "محلي", hi: "स्थानीय", bn: "স্থানীয়",
    ur: "مقامی", id: "Lokal", ms: "Tempatan", vi: "Trong nước",
    th: "ท้องถิ่น", ja: "国内", ko: "국내",
    "zh-CN": "本地", "zh-TW": "本地",
  },
  "Official": {
    fr: "Officiel", es: "Oficial", pt: "Oficial", de: "Offiziell",
    it: "Ufficiale", nl: "Officieel", pl: "Oficjalne", ru: "Официально",
    tr: "Resmi", ar: "رسمي", hi: "आधिकारिक", bn: "অফিশিয়াল",
    ur: "باضابطہ", id: "Resmi", ms: "Rasmi", vi: "Chính thức",
    th: "ทางการ", ja: "公式", ko: "공식",
    "zh-CN": "官方", "zh-TW": "官方",
  },
  "Transfers": {
    fr: "Transferts", es: "Fichajes", pt: "Transferências", de: "Transfers",
    it: "Calciomercato", nl: "Transfers", pl: "Transfery", ru: "Трансферы",
    tr: "Transferler", ar: "الانتقالات", hi: "ट्रांसफर", bn: "দলবদল",
    ur: "ٹرانسفرز", id: "Transfer", ms: "Perpindahan", vi: "Chuyển nhượng",
    th: "ซื้อขายนักเตะ", ja: "移籍", ko: "이적",
    "zh-CN": "转会", "zh-TW": "轉會",
  },
  "Rumours": {
    fr: "Rumeurs", es: "Rumores", pt: "Rumores", de: "Gerüchte",
    it: "Voci", nl: "Geruchten", pl: "Plotki", ru: "Слухи",
    tr: "Söylentiler", ar: "شائعات", hi: "अफवाहें", bn: "গুজব",
    ur: "افواہیں", id: "Rumor", ms: "Khabar Angin", vi: "Tin đồn",
    th: "ข่าวลือ", ja: "噂", ko: "루머",
    "zh-CN": "传闻", "zh-TW": "傳聞",
  },
  "Trending news": {
    fr: "Actualités tendance", es: "Noticias en tendencia", pt: "Notícias em alta", de: "Trend-Nachrichten",
    it: "Notizie di tendenza", nl: "Trending nieuws", pl: "Popularne wiadomości", ru: "Тренды новостей",
    tr: "Trend Haberler", ar: "الأخبار الرائجة", hi: "ट्रेंडिंग समाचार", bn: "ট্রেন্ডিং সংবাদ",
    ur: "مقبول خبریں", id: "Berita Tren", ms: "Berita Trending", vi: "Tin thịnh hành",
    th: "ข่าวยอดนิยม", ja: "トレンドニュース", ko: "트렌딩 뉴스",
    "zh-CN": "热门新闻", "zh-TW": "熱門新聞",
  },
  "Trending News": {
    fr: "Actualités tendance", es: "Noticias en tendencia", pt: "Notícias em alta", de: "Trend-Nachrichten",
    it: "Notizie di tendenza", nl: "Trending nieuws", pl: "Popularne wiadomości", ru: "Тренды новостей",
    tr: "Trend Haberler", ar: "الأخبار الرائجة", hi: "ट्रेंडिंग समाचार", bn: "ট্রেন্ডিং সংবাদ",
    ur: "مقبول خبریں", id: "Berita Tren", ms: "Berita Trending", vi: "Tin thịnh hành",
    th: "ข่าวยอดนิยม", ja: "トレンドニュース", ko: "트렌딩 뉴스",
    "zh-CN": "热门新闻", "zh-TW": "熱門新聞",
  },
  "Club news": {
    fr: "Actus du club", es: "Noticias del club", pt: "Notícias do clube", de: "Vereinsnews",
    it: "Notizie del club", nl: "Clubnieuws", pl: "Wiadomości klubowe", ru: "Новости клуба",
    tr: "Kulüp Haberleri", ar: "أخبار النادي", hi: "क्लब समाचार", bn: "ক্লাব সংবাদ",
    ur: "کلب خبریں", id: "Berita Klub", ms: "Berita Kelab", vi: "Tin câu lạc bộ",
    th: "ข่าวสโมสร", ja: "クラブニュース", ko: "클럽 뉴스",
    "zh-CN": "俱乐部新闻", "zh-TW": "俱樂部新聞",
  },
  "Club News": {
    fr: "Actus du club", es: "Noticias del club", pt: "Notícias do clube", de: "Vereinsnews",
    it: "Notizie del club", nl: "Clubnieuws", pl: "Wiadomości klubowe", ru: "Новости клуба",
    tr: "Kulüp Haberleri", ar: "أخبار النادي", hi: "क्लब समाचार", bn: "ক্লাব সংবাদ",
    ur: "کلب خبریں", id: "Berita Klub", ms: "Berita Kelab", vi: "Tin câu lạc bộ",
    th: "ข่าวสโมสร", ja: "クラブニュース", ko: "클럽 뉴스",
    "zh-CN": "俱乐部新闻", "zh-TW": "俱樂部新聞",
  },
  "Latest news": {
    fr: "Dernières actus", es: "Últimas noticias", pt: "Últimas notícias", de: "Neueste Nachrichten",
    it: "Ultime notizie", nl: "Laatste nieuws", pl: "Najnowsze wiadomości", ru: "Последние новости",
    tr: "Son Haberler", ar: "آخر الأخبار", hi: "ताज़ा खबरें", bn: "সর্বশেষ সংবাদ",
    ur: "تازہ ترین خبریں", id: "Berita Terbaru", ms: "Berita Terkini", vi: "Tin mới nhất",
    th: "ข่าวล่าสุด", ja: "最新ニュース", ko: "최신 뉴스",
    "zh-CN": "最新新闻", "zh-TW": "最新新聞",
  },
  "Latest News": {
    fr: "Dernières actus", es: "Últimas noticias", pt: "Últimas notícias", de: "Neueste Nachrichten",
    it: "Ultime notizie", nl: "Laatste nieuws", pl: "Najnowsze wiadomości", ru: "Последние новости",
    tr: "Son Haberler", ar: "آخر الأخبار", hi: "ताज़ा खबरें", bn: "সর্বশেষ সংবাদ",
    ur: "تازہ ترین خبریں", id: "Berita Terbaru", ms: "Berita Terkini", vi: "Tin mới nhất",
    th: "ข่าวล่าสุด", ja: "最新ニュース", ko: "최신 뉴스",
    "zh-CN": "最新新闻", "zh-TW": "最新新聞",
  },
  "Videos": {
    fr: "Vidéos", es: "Videos", pt: "Vídeos", de: "Videos",
    it: "Video", nl: "Video's", pl: "Wideo", ru: "Видео",
    tr: "Videolar", ar: "فيديوهات", hi: "वीडियो", bn: "ভিডিও",
    ur: "ویڈیوز", id: "Video", ms: "Video", vi: "Video",
    th: "วิดีโอ", ja: "動画", ko: "동영상",
    "zh-CN": "视频", "zh-TW": "影片",
  },
  "Show all": {
    fr: "Tout voir", es: "Ver todo", pt: "Ver tudo", de: "Alle anzeigen",
    it: "Mostra tutto", nl: "Alles tonen", pl: "Pokaż wszystko", ru: "Показать все",
    tr: "Tümünü gör", ar: "عرض الكل", hi: "सभी देखें", bn: "সব দেখুন",
    ur: "سب دیکھیں", id: "Lihat semua", ms: "Lihat semua", vi: "Xem tất cả",
    th: "ดูทั้งหมด", ja: "すべて表示", ko: "모두 보기",
    "zh-CN": "查看全部", "zh-TW": "查看全部",
  },
  "See all": {
    fr: "Voir tout", es: "Ver todo", pt: "Ver tudo", de: "Alle ansehen",
    it: "Vedi tutto", nl: "Alles bekijken", pl: "Zobacz wszystko", ru: "Смотреть все",
    tr: "Hepsini gör", ar: "مشاهدة الكل", hi: "सभी देखें", bn: "সব দেখুন",
    ur: "سب دیکھیں", id: "Lihat semua", ms: "Lihat semua", vi: "Xem tất cả",
    th: "ดูทั้งหมด", ja: "すべて見る", ko: "전체 보기",
    "zh-CN": "查看全部", "zh-TW": "查看全部",
  },
  "See All": {
    fr: "Voir tout", es: "Ver todo", pt: "Ver tudo", de: "Alle ansehen",
    it: "Vedi tutto", nl: "Alles bekijken", pl: "Zobacz wszystko", ru: "Смотреть все",
    tr: "Hepsini gör", ar: "مشاهدة الكل", hi: "सभी देखें", bn: "সব দেখুন",
    ur: "سب دیکھیں", id: "Lihat semua", ms: "Lihat semua", vi: "Xem tất cả",
    th: "ดูทั้งหมด", ja: "すべて見る", ko: "전체 보기",
    "zh-CN": "查看全部", "zh-TW": "查看全部",
  },
  "Search club, player, news...": {
    fr: "Rechercher club, joueur, actu...", es: "Buscar club, jugador, noticias...",
    pt: "Buscar clube, jogador, notícias...", de: "Verein, Spieler, News suchen...",
    it: "Cerca club, giocatore, notizie...", nl: "Zoek club, speler, nieuws...",
    pl: "Szukaj klubu, gracza, newsów...", ru: "Поиск клуба, игрока, новостей...",
    tr: "Kulüp, oyuncu, haber ara...", ar: "ابحث عن نادٍ، لاعب، خبر...",
    hi: "क्लब, खिलाड़ी, समाचार खोजें...", bn: "ক্লাব, খেলোয়াড়, সংবাদ খুঁজুন...",
    ur: "کلب، کھلاڑی، خبریں تلاش کریں...", id: "Cari klub, pemain, berita...",
    ms: "Cari kelab, pemain, berita...", vi: "Tìm câu lạc bộ, cầu thủ, tin tức...",
    th: "ค้นหาสโมสร นักเตะ ข่าว...", ja: "クラブ、選手、ニュースを検索...",
    ko: "클럽, 선수, 뉴스 검색...", "zh-CN": "搜索俱乐部、球员、新闻...", "zh-TW": "搜尋俱樂部、球員、新聞...",
  },
  "Search news, clubs, players": {
    fr: "Rechercher actus, clubs, joueurs", es: "Buscar noticias, clubes, jugadores",
    pt: "Buscar notícias, clubes, jogadores", de: "News, Vereine, Spieler suchen",
    it: "Cerca notizie, club, giocatori", nl: "Zoek nieuws, clubs, spelers",
    pl: "Szukaj newsów, klubów, graczy", ru: "Поиск новостей, клубов, игроков",
    tr: "Haber, kulüp, oyuncu ara", ar: "ابحث عن الأخبار والأندية واللاعبين",
    hi: "समाचार, क्लब, खिलाड़ी खोजें", bn: "সংবাদ, ক্লাব, খেলোয়াড় খুঁজুন",
    ur: "خبریں، کلب، کھلاڑی تلاش کریں", id: "Cari berita, klub, pemain",
    ms: "Cari berita, kelab, pemain", vi: "Tìm tin tức, câu lạc bộ, cầu thủ",
    th: "ค้นหาข่าว สโมสร นักเตะ", ja: "ニュース、クラブ、選手を検索",
    ko: "뉴스, 클럽, 선수 검색", "zh-CN": "搜索新闻、俱乐部、球员", "zh-TW": "搜尋新聞、俱樂部、球員",
  },
  "Log in": {
    fr: "Se connecter", es: "Iniciar sesión", pt: "Entrar", de: "Anmelden",
    it: "Accedi", nl: "Inloggen", pl: "Zaloguj się", ru: "Войти",
    tr: "Giriş yap", ar: "تسجيل الدخول", hi: "लॉग इन", bn: "লগ ইন",
    ur: "لاگ ان", id: "Masuk", ms: "Log masuk", vi: "Đăng nhập",
    th: "เข้าสู่ระบบ", ja: "ログイン", ko: "로그인",
    "zh-CN": "登录", "zh-TW": "登入",
  },
  "Log out": {
    fr: "Déconnexion", es: "Cerrar sesión", pt: "Sair", de: "Abmelden",
    it: "Esci", nl: "Uitloggen", pl: "Wyloguj się", ru: "Выйти",
    tr: "Çıkış yap", ar: "تسجيل الخروج", hi: "लॉग आउट", bn: "লগ আউট",
    ur: "لاگ آؤٹ", id: "Keluar", ms: "Log keluar", vi: "Đăng xuất",
    th: "ออกจากระบบ", ja: "ログアウト", ko: "로그아웃",
    "zh-CN": "退出登录", "zh-TW": "登出",
  },
  "Language": {
    fr: "Langue", es: "Idioma", pt: "Idioma", de: "Sprache",
    it: "Lingua", nl: "Taal", pl: "Język", ru: "Язык",
    tr: "Dil", ar: "اللغة", hi: "भाषा", bn: "ভাষা",
    ur: "زبان", id: "Bahasa", ms: "Bahasa", vi: "Ngôn ngữ",
    th: "ภาษา", ja: "言語", ko: "언어",
    "zh-CN": "语言", "zh-TW": "語言",
  },
  "Language & Translation": {
    fr: "Langue et traduction", es: "Idioma y traducción", pt: "Idioma e tradução", de: "Sprache & Übersetzung",
    it: "Lingua e traduzione", nl: "Taal en vertaling", pl: "Język i tłumaczenie", ru: "Язык и перевод",
    tr: "Dil ve Çeviri", ar: "اللغة والترجمة", hi: "भाषा और अनुवाद", bn: "ভাষা ও অনুবাদ",
    ur: "زبان اور ترجمہ", id: "Bahasa & Terjemahan", ms: "Bahasa & Terjemahan", vi: "Ngôn ngữ & Dịch",
    th: "ภาษาและการแปล", ja: "言語と翻訳", ko: "언어 및 번역",
    "zh-CN": "语言与翻译", "zh-TW": "語言與翻譯",
  },
  "Dark theme": {
    fr: "Thème sombre", es: "Tema oscuro", pt: "Tema escuro", de: "Dunkles Design",
    it: "Tema scuro", nl: "Donker thema", pl: "Ciemny motyw", ru: "Тёмная тема",
    tr: "Koyu tema", ar: "الوضع الداكن", hi: "डार्क थीम", bn: "ডার্ক থিম",
    ur: "ڈارک تھیم", id: "Tema gelap", ms: "Tema gelap", vi: "Giao diện tối",
    th: "ธีมมืด", ja: "ダークテーマ", ko: "다크 테마",
    "zh-CN": "深色主题", "zh-TW": "深色主題",
  },
  "Light theme": {
    fr: "Thème clair", es: "Tema claro", pt: "Tema claro", de: "Helles Design",
    it: "Tema chiaro", nl: "Licht thema", pl: "Jasny motyw", ru: "Светлая тема",
    tr: "Açık tema", ar: "الوضع الفاتح", hi: "लाइट थीम", bn: "লাইট থিম",
    ur: "لائٹ تھیم", id: "Tema terang", ms: "Tema cerah", vi: "Giao diện sáng",
    th: "ธีมสว่าง", ja: "ライトテーマ", ko: "라이트 테마",
    "zh-CN": "浅色主题", "zh-TW": "淺色主題",
  },
  "Header Style": {
    fr: "Style d'en-tête", es: "Estilo de encabezado", pt: "Estilo do cabeçalho", de: "Header-Stil",
    it: "Stile intestazione", nl: "Koptekststijl", pl: "Styl nagłówka", ru: "Стиль шапки",
    tr: "Başlık Stili", ar: "نمط الرأس", hi: "हेडर स्टाइल", bn: "হেডার স্টাইল",
    ur: "ہیڈر اسٹائل", id: "Gaya Header", ms: "Gaya Pengepala", vi: "Kiểu tiêu đề",
    th: "สไตล์ส่วนหัว", ja: "ヘッダースタイル", ko: "헤더 스타일",
    "zh-CN": "顶部栏样式", "zh-TW": "頂部欄樣式",
  },
  "Default": {
    fr: "Par défaut", es: "Predeterminado", pt: "Padrão", de: "Standard",
    it: "Predefinito", nl: "Standaard", pl: "Domyślny", ru: "По умолчанию",
    tr: "Varsayılan", ar: "افتراضي", hi: "डिफ़ॉल्ट", bn: "ডিফল্ট",
    ur: "ڈیفالٹ", id: "Default", ms: "Lalai", vi: "Mặc định",
    th: "ค่าเริ่มต้น", ja: "デフォルト", ko: "기본값",
    "zh-CN": "默认", "zh-TW": "預設",
  },
  "Green": {
    fr: "Vert", es: "Verde", pt: "Verde", de: "Grün",
    it: "Verde", nl: "Groen", pl: "Zielony", ru: "Зелёный",
    tr: "Yeşil", ar: "أخضر", hi: "हरा", bn: "সবুজ",
    ur: "سبز", id: "Hijau", ms: "Hijau", vi: "Xanh lá",
    th: "สีเขียว", ja: "グリーン", ko: "그린",
    "zh-CN": "绿色", "zh-TW": "綠色",
  },
  "Red": {
    fr: "Rouge", es: "Rojo", pt: "Vermelho", de: "Rot",
    it: "Rosso", nl: "Rood", pl: "Czerwony", ru: "Красный",
    tr: "Kırmızı", ar: "أحمر", hi: "लाल", bn: "লাল",
    ur: "سرخ", id: "Merah", ms: "Merah", vi: "Đỏ",
    th: "สีแดง", ja: "レッド", ko: "레드",
    "zh-CN": "红色", "zh-TW": "紅色",
  },
  "Appearance": {
    fr: "Apparence", es: "Apariencia", pt: "Aparência", de: "Darstellung",
    it: "Aspetto", nl: "Weergave", pl: "Wygląd", ru: "Внешний вид",
    tr: "Görünüm", ar: "المظهر", hi: "दिखावट", bn: "উপস্থিতি",
    ur: "ظاہری شکل", id: "Tampilan", ms: "Penampilan", vi: "Giao diện",
    th: "รูปลักษณ์", ja: "外観", ko: "화면 설정",
    "zh-CN": "外观", "zh-TW": "外觀",
  },
  "Settings": {
    fr: "Paramètres", es: "Ajustes", pt: "Configurações", de: "Einstellungen",
    it: "Impostazioni", nl: "Instellingen", pl: "Ustawienia", ru: "Настройки",
    tr: "Ayarlar", ar: "الإعدادات", hi: "सेटिंग्स", bn: "সেটিংস",
    ur: "ترتیبات", id: "Pengaturan", ms: "Tetapan", vi: "Cài đặt",
    th: "การตั้งค่า", ja: "設定", ko: "설정",
    "zh-CN": "设置", "zh-TW": "設定",
  },
  "Rate us": {
    fr: "Nous évaluer", es: "Califícanos", pt: "Avalie-nos", de: "Bewerten",
    it: "Valutaci", nl: "Beoordeel ons", pl: "Oceń nas", ru: "Оценить нас",
    tr: "Bizi değerlendir", ar: "قيّمنا", hi: "रेट करें", bn: "রেটিং দিন",
    ur: "ہمیں ریٹ کریں", id: "Beri nilai", ms: "Nilai kami", vi: "Đánh giá",
    th: "ให้คะแนนเรา", ja: "評価する", ko: "평가하기",
    "zh-CN": "给我们评分", "zh-TW": "為我們評分",
  },
  "Feedback": {
    fr: "Commentaires", es: "Comentarios", pt: "Feedback", de: "Feedback",
    it: "Feedback", nl: "Feedback", pl: "Opinia", ru: "Отзыв",
    tr: "Geri bildirim", ar: "ملاحظات", hi: "प्रतिक्रिया", bn: "মতামত",
    ur: "رائے", id: "Masukan", ms: "Maklum balas", vi: "Phản hồi",
    th: "ข้อเสนอแนะ", ja: "フィードバック", ko: "피드백",
    "zh-CN": "意见反馈", "zh-TW": "意見回饋",
  },
  "About us": {
    fr: "À propos", es: "Sobre nosotros", pt: "Sobre nós", de: "Über uns",
    it: "Chi siamo", nl: "Over ons", pl: "O nas", ru: "О нас",
    tr: "Hakkımızda", ar: "معلومات عنا", hi: "हमारे बारे में", bn: "আমাদের সম্পর্কে",
    ur: "ہمارے بارے میں", id: "Tentang kami", ms: "Tentang kami", vi: "Về chúng tôi",
    th: "เกี่ยวกับเรา", ja: "私たちについて", ko: "앱 정보",
    "zh-CN": "关于我们", "zh-TW": "關於我們",
  },
  "Contact us": {
    fr: "Nous contacter", es: "Contáctanos", pt: "Fale conosco", de: "Kontakt",
    it: "Contattaci", nl: "Contact", pl: "Kontakt", ru: "Связаться с нами",
    tr: "Bize ulaşın", ar: "اتصل بنا", hi: "संपर्क करें", bn: "যোগাযোগ করুন",
    ur: "ہم سے رابطہ کریں", id: "Hubungi kami", ms: "Hubungi kami", vi: "Liên hệ",
    th: "ติดต่อเรา", ja: "お問い合わせ", ko: "문의하기",
    "zh-CN": "联系我们", "zh-TW": "聯絡我們",
  },
  "Privacy/Policy": {
    fr: "Confidentialité", es: "Privacidad y política", pt: "Privacidade/Política", de: "Datenschutz",
    it: "Privacy/Policy", nl: "Privacybeleid", pl: "Prywatność/Polityka", ru: "Конфиденциальность",
    tr: "Gizlilik/Politika", ar: "الخصوصية/السياسة", hi: "गोपनीयता/नीति", bn: "গোপনীয়তা/নীতি",
    ur: "رازداری/پالیسی", id: "Privasi/Kebijakan", ms: "Privasi/Dasar", vi: "Quyền riêng tư",
    th: "ความเป็นส่วนตัว/นโยบาย", ja: "プライバシー/ポリシー", ko: "개인정보/정책",
    "zh-CN": "隐私政策", "zh-TW": "隱私權政策",
  },
  "View profile · Saved & History": {
    fr: "Voir le profil · Enregistrés & Historique", es: "Ver perfil · Guardados e Historial",
    pt: "Ver perfil · Salvos e Histórico", de: "Profil ansehen · Gespeichert & Verlauf",
    it: "Vedi profilo · Salvati e Cronologia", nl: "Profiel bekijken · Opgeslagen & Geschiedenis",
    pl: "Zobacz profil · Zapisane i Historia", ru: "Профиль · Сохранённое и История",
    tr: "Profili gör · Kaydedilenler ve Geçmiş", ar: "عرض الملف · المحفوظات والسجل",
    hi: "प्रोफ़ाइल देखें · सहेजे गए और इतिहास", bn: "প্রোফাইল দেখুন · সংরক্ষিত ও ইতিহাস",
    ur: "پروفائل دیکھیں · محفوظ شدہ اور تاریخ", id: "Lihat profil · Tersimpan & Riwayat",
    ms: "Lihat profil · Disimpan & Sejarah", vi: "Xem hồ sơ · Đã lưu & Lịch sử",
    th: "ดูโปรไฟล์ · ที่บันทึกและประวัติ", ja: "プロフィール · 保存済み・履歴",
    ko: "프로필 보기 · 저장됨 및 기록", "zh-CN": "查看资料 · 收藏与历史", "zh-TW": "查看個人資料 · 收藏與紀錄",
  },
  "All": {
    fr: "Tout", es: "Todos", pt: "Todos", de: "Alle",
    it: "Tutti", nl: "Alle", pl: "Wszystkie", ru: "Все",
    tr: "Tümü", ar: "الكل", hi: "सभी", bn: "সব",
    ur: "تمام", id: "Semua", ms: "Semua", vi: "Tất cả",
    th: "ทั้งหมด", ja: "すべて", ko: "전체",
    "zh-CN": "全部", "zh-TW": "全部",
  },
  "Follow": {
    fr: "Suivre", es: "Seguir", pt: "Seguir", de: "Folgen",
    it: "Segui", nl: "Volgen", pl: "Obserwuj", ru: "Подписаться",
    tr: "Takip et", ar: "متابعة", hi: "फ़ॉलो करें", bn: "অনুসরণ করুন",
    ur: "فالو کریں", id: "Ikuti", ms: "Ikut", vi: "Theo dõi",
    th: "ติดตาม", ja: "フォロー", ko: "팔로우",
    "zh-CN": "关注", "zh-TW": "關注",
  },
  "Top": {
    fr: "Top", es: "Destacados", pt: "Principais", de: "Top",
    it: "Top", nl: "Top", pl: "Top", ru: "Топ",
    tr: "Öne çıkan", ar: "الأهم", hi: "शीर्ष", bn: "শীর্ষ",
    ur: "سرفہرست", id: "Teratas", ms: "Utama", vi: "Nổi bật",
    th: "ยอดนิยม", ja: "トップ", ko: "인기",
    "zh-CN": "热门", "zh-TW": "熱門",
  },
  "LIVE": {
    fr: "EN DIRECT", es: "EN VIVO", pt: "AO VIVO", de: "LIVE",
    it: "IN DIRETTA", nl: "LIVE", pl: "NA ŻYWO", ru: "LIVE",
    tr: "CANLI", ar: "مباشر", hi: "लाइव", bn: "লাইভ",
    ur: "لائیو", id: "LANGSUNG", ms: "LANGSUNG", vi: "TRỰC TIẾP",
    th: "สด", ja: "ライブ", ko: "라이브",
    "zh-CN": "直播", "zh-TW": "直播",
  },
  "Live": {
    fr: "En direct", es: "En vivo", pt: "Ao vivo", de: "Live",
    it: "Live", nl: "Live", pl: "Na żywo", ru: "Live",
    tr: "Canlı", ar: "مباشر", hi: "लाइव", bn: "লাইভ",
    ur: "لائیو", id: "Langsung", ms: "Langsung", vi: "Trực tiếp",
    th: "ถ่ายทอดสด", ja: "ライブ", ko: "라이브",
    "zh-CN": "直播", "zh-TW": "直播",
  },
  "Full Time": {
    fr: "Fin du match", es: "Finalizado", pt: "Fim de jogo", de: "Abpfiff",
    it: "Fine partita", nl: "Eindstand", pl: "Koniec meczu", ru: "Матч окончен",
    tr: "Maç Sonu", ar: "نهاية المباراة", hi: "पूर्ण समय", bn: "ফুল টাইম",
    ur: "مکمل وقت", id: "Selesai", ms: "Masa Penuh", vi: "Hết giờ",
    th: "จบการแข่งขัน", ja: "試合終了", ko: "경기 종료",
    "zh-CN": "全场结束", "zh-TW": "全場結束",
  },
  "Half Time": {
    fr: "Mi-temps", es: "Descanso", pt: "Intervalo", de: "Halbzeit",
    it: "Intervallo", nl: "Rust", pl: "Przerwa", ru: "Перерыв",
    tr: "Devre Arası", ar: "نهاية الشوط الأول", hi: "मध्यांतर", bn: "হাফ টাইম",
    ur: "ہاف ٹائم", id: "Paruh Waktu", ms: "Separuh Masa", vi: "Hiệp 1",
    th: "พักครึ่ง", ja: "ハーフタイム", ko: "하프타임",
    "zh-CN": "半场", "zh-TW": "半場",
  },
  "Scheduled": {
    fr: "Programmé", es: "Programado", pt: "Agendado", de: "Angesetzt",
    it: "In programma", nl: "Gepland", pl: "Zaplanowany", ru: "Скоро",
    tr: "Planlandı", ar: "مجدول", hi: "निर्धारित", bn: "নির্ধারিত",
    ur: "طے شدہ", id: "Dijadwalkan", ms: "Dijadualkan", vi: "Sắp diễn ra",
    th: "กำหนดการ", ja: "予定", ko: "예정",
    "zh-CN": "未开赛", "zh-TW": "未開賽",
  },
  "Fixtures": {
    fr: "Calendrier", es: "Calendario", pt: "Calendário", de: "Spielplan",
    it: "Calendario", nl: "Programma", pl: "Terminarz", ru: "Календарь",
    tr: "Fikstür", ar: "المباريات القادمة", hi: "फिक्स्चर", bn: "সূচি",
    ur: "شیڈول", id: "Jadwal", ms: "Jadual", vi: "Lịch thi đấu",
    th: "โปรแกรม", ja: "日程", ko: "일정",
    "zh-CN": "赛程", "zh-TW": "賽程",
  },
  "Results": {
    fr: "Résultats", es: "Resultados", pt: "Resultados", de: "Ergebnisse",
    it: "Risultati", nl: "Uitslagen", pl: "Wyniki", ru: "Результаты",
    tr: "Sonuçlar", ar: "النتائج", hi: "परिणाम", bn: "ফলাফল",
    ur: "نتائج", id: "Hasil", ms: "Keputusan", vi: "Kết quả",
    th: "ผลการแข่งขัน", ja: "結果", ko: "결과",
    "zh-CN": "赛果", "zh-TW": "賽果",
  },
  "Game cast": {
    fr: "Actions du match", es: "En directo", pt: "Lance a lance", de: "Ticker",
    it: "Cronaca live", nl: "Wedstrijdverloop", pl: "Przebieg meczu", ru: "Ход матча",
    tr: "Canlı Anlatım", ar: "مجريات المباراة", hi: "मैच कास्ट", bn: "ম্যাচ কাস্ট",
    ur: "میچ کاسٹ", id: "Jalannya Laga", ms: "Ulasan Perlawanan", vi: "Diễn biến",
    th: "สรุปเกม", ja: "試合経過", ko: "경기 중계",
    "zh-CN": "赛况", "zh-TW": "賽況",
  },
  "Team stats": {
    fr: "Stats équipes", es: "Estadísticas", pt: "Estatísticas", de: "Team-Statistik",
    it: "Statistiche", nl: "Teamstatistieken", pl: "Statystyki drużyn", ru: "Статистика команд",
    tr: "Takım İstatistikleri", ar: "إحصائيات الفريق", hi: "टीम आंकड़े", bn: "দলের পরিসংখ্যান",
    ur: "ٹیم کے اعدادوشمار", id: "Statistik Tim", ms: "Statistik Pasukan", vi: "Thống kê đội",
    th: "สถิติทีม", ja: "チーム統計", ko: "팀 통계",
    "zh-CN": "球队数据", "zh-TW": "球隊數據",
  },
  "Commentary": {
    fr: "Commentaires", es: "Comentarios", pt: "Comentários", de: "Kommentar",
    it: "Commento", nl: "Commentaar", pl: "Komentarz", ru: "Комментарии",
    tr: "Yorumlar", ar: "التعليق المباشر", hi: "कमेंट्री", bn: "ধারাভাষ্য",
    ur: "کمنٹری", id: "Komentar", ms: "Ulasan", vi: "Bình luận",
    th: "บรรยายสด", ja: "実況", ko: "해설",
    "zh-CN": "文字解说", "zh-TW": "文字轉播",
  },
  "Lineups": {
    fr: "Compositions", es: "Alineaciones", pt: "Escalações", de: "Aufstellungen",
    it: "Formazioni", nl: "Opstellingen", pl: "Składy", ru: "Составы",
    tr: "Kadrolar", ar: "التشكيلات", hi: "लाइनअप", bn: "লাইনআপ",
    ur: "لائن اپ", id: "Susunan Pemain", ms: "Barisan Pemain", vi: "Đội hình",
    th: "รายชื่อผู้เล่น", ja: "ラインナップ", ko: "라인업",
    "zh-CN": "阵容", "zh-TW": "陣容",
  },
  "Chat": {
    fr: "Chat", es: "Chat", pt: "Chat", de: "Chat",
    it: "Chat", nl: "Chat", pl: "Czat", ru: "Чат",
    tr: "Sohbet", ar: "الدردشة", hi: "चैट", bn: "চ্যাট",
    ur: "چیٹ", id: "Obrolan", ms: "Sembang", vi: "Trò chuyện",
    th: "แชท", ja: "チャット", ko: "채팅",
    "zh-CN": "聊天室", "zh-TW": "聊天室",
  },
  "Odds": {
    fr: "Cotes", es: "Cuotas", pt: "Odds", de: "Quoten",
    it: "Quote", nl: "Quoteringen", pl: "Kursy", ru: "Коэффициенты",
    tr: "Oranlar", ar: "الاحتمالات", hi: "ऑड्स", bn: "অডস",
    ur: "اوڈز", id: "Peluang", ms: "Peluang", vi: "Tỷ lệ",
    th: "อัตราต่อรอง", ja: "オッズ", ko: "배당률",
    "zh-CN": "赔率", "zh-TW": "賠率",
  },
  "Tables": {
    fr: "Classements", es: "Tablas", pt: "Classificação", de: "Tabellen",
    it: "Classifiche", nl: "Standen", pl: "Tabele", ru: "Таблицы",
    tr: "Puan Durumu", ar: "الترتيب", hi: "तालिका", bn: "পয়েন্ট টেবিল",
    ur: "ٹیبلز", id: "Klasemen", ms: "Carta", vi: "Bảng xếp hạng",
    th: "ตารางคะแนน", ja: "順位表", ko: "순위표",
    "zh-CN": "积分榜", "zh-TW": "積分榜",
  },
  "Players": {
    fr: "Joueurs", es: "Jugadores", pt: "Jogadores", de: "Spieler",
    it: "Giocatori", nl: "Spelers", pl: "Zawodnicy", ru: "Игроки",
    tr: "Oyuncular", ar: "اللاعبون", hi: "खिलाड़ी", bn: "খেলোয়াড়",
    ur: "کھلاڑی", id: "Pemain", ms: "Pemain", vi: "Cầu thủ",
    th: "นักเตะ", ja: "選手", ko: "선수",
    "zh-CN": "球员", "zh-TW": "球員",
  },
  "Teams": {
    fr: "Équipes", es: "Equipos", pt: "Times", de: "Teams",
    it: "Squadre", nl: "Teams", pl: "Drużyny", ru: "Команды",
    tr: "Takımlar", ar: "الفرق", hi: "टीमें", bn: "দলসমূহ",
    ur: "ٹیمیں", id: "Tim", ms: "Pasukan", vi: "Đội bóng",
    th: "ทีม", ja: "チーム", ko: "팀",
    "zh-CN": "球队", "zh-TW": "球隊",
  },
  "Info": {
    fr: "Infos", es: "Info", pt: "Info", de: "Info",
    it: "Info", nl: "Info", pl: "Informacje", ru: "Инфо",
    tr: "Bilgi", ar: "معلومات", hi: "जानकारी", bn: "তথ্য",
    ur: "معلومات", id: "Info", ms: "Info", vi: "Thông tin",
    th: "ข้อมูล", ja: "情報", ko: "정보",
    "zh-CN": "资料", "zh-TW": "資料",
  },
  "Rating": {
    fr: "Note", es: "Valoración", pt: "Avaliação", de: "Bewertung",
    it: "Voto", nl: "Beoordeling", pl: "Ocena", ru: "Рейтинг",
    tr: "Puan", ar: "التقييم", hi: "रेटिंग", bn: "রেটিং",
    ur: "ریٹنگ", id: "Rating", ms: "Penilaian", vi: "Điểm số",
    th: "คะแนน", ja: "評価", ko: "평점",
    "zh-CN": "评分", "zh-TW": "評分",
  },
  "Match": {
    fr: "Match", es: "Partido", pt: "Jogo", de: "Spiel",
    it: "Partita", nl: "Wedstrijd", pl: "Mecz", ru: "Матч",
    tr: "Maç", ar: "المباراة", hi: "मैच", bn: "ম্যাচ",
    ur: "میچ", id: "Laga", ms: "Perlawanan", vi: "Trận đấu",
    th: "แมตช์", ja: "試合", ko: "경기",
    "zh-CN": "比赛", "zh-TW": "比賽",
  },
  "Match Highlights": {
    fr: "Temps forts", es: "Resúmenes", pt: "Melhores Momentos", de: "Spiel-Highlights",
    it: "Highlights", nl: "Samenvattingen", pl: "Skróty meczów", ru: "Обзоры матчей",
    tr: "Maç Özetleri", ar: "ملخصات المباريات", hi: "मैच हाइलाइट्स", bn: "ম্যাচ হাইলাইটস",
    ur: "میچ ہائی لائٹس", id: "Cuplikan Laga", ms: "Sorotan Perlawanan", vi: "Highlights trận đấu",
    th: "ไฮไลท์การแข่งขัน", ja: "ハイライト", ko: "경기 하이라이트",
    "zh-CN": "比赛集锦", "zh-TW": "比賽精華",
  },
  "All Highlights": {
    fr: "Tous les résumés", es: "Todos los resúmenes", pt: "Todos os destaques", de: "Alle Highlights",
    it: "Tutti gli highlights", nl: "Alle samenvattingen", pl: "Wszystkie skróty", ru: "Все обзоры",
    tr: "Tüm Özetler", ar: "كل الملخصات", hi: "सभी हाइलाइट्स", bn: "সব হাইলাইটস",
    ur: "تمام ہائی لائٹس", id: "Semua Cuplikan", ms: "Semua Sorotan", vi: "Tất cả Highlights",
    th: "ไฮไลท์ทั้งหมด", ja: "すべてのハイライト", ko: "전체 하이라이트",
    "zh-CN": "全部集锦", "zh-TW": "全部精華",
  },
  "User Profile": {
    fr: "Profil utilisateur", es: "Perfil de usuario", pt: "Perfil do usuário", de: "Benutzerprofil",
    it: "Profilo utente", nl: "Gebruikersprofiel", pl: "Profil użytkownika", ru: "Профиль",
    tr: "Kullanıcı Profili", ar: "ملف المستخدم", hi: "उपयोगकर्ता प्रोफ़ाइल", bn: "ব্যবহারকারীর প্রোফাইল",
    ur: "صارف پروفائل", id: "Profil Pengguna", ms: "Profil Pengguna", vi: "Hồ sơ người dùng",
    th: "โปรไฟล์ผู้ใช้", ja: "ユーザープロフィール", ko: "사용자 프로필",
    "zh-CN": "个人资料", "zh-TW": "個人資料",
  },
  "Saved": {
    fr: "Enregistrés", es: "Guardados", pt: "Salvos", de: "Gespeichert",
    it: "Salvati", nl: "Opgeslagen", pl: "Zapisane", ru: "Сохранённое",
    tr: "Kaydedilenler", ar: "المحفوظات", hi: "सहेजे गए", bn: "সংরক্ষিত",
    ur: "محفوظ شدہ", id: "Tersimpan", ms: "Disimpan", vi: "Đã lưu",
    th: "ที่บันทึก", ja: "保存済み", ko: "저장됨",
    "zh-CN": "收藏", "zh-TW": "收藏",
  },
  "Save": {
    fr: "Enregistrer", es: "Guardar", pt: "Salvar", de: "Speichern",
    it: "Salva", nl: "Opslaan", pl: "Zapisz", ru: "Сохранить",
    tr: "Kaydet", ar: "حفظ", hi: "सहेजें", bn: "সংরক্ষণ করুন",
    ur: "محفوظ کریں", id: "Simpan", ms: "Simpan", vi: "Lưu",
    th: "บันทึก", ja: "保存", ko: "저장",
    "zh-CN": "收藏", "zh-TW": "收藏",
  },
  "History": {
    fr: "Historique", es: "Historial", pt: "Histórico", de: "Verlauf",
    it: "Cronologia", nl: "Geschiedenis", pl: "Historia", ru: "История",
    tr: "Geçmiş", ar: "السجل", hi: "इतिहास", bn: "ইতিহাস",
    ur: "تاریخ", id: "Riwayat", ms: "Sejarah", vi: "Lịch sử",
    th: "ประวัติ", ja: "履歴", ko: "기록",
    "zh-CN": "历史记录", "zh-TW": "歷史紀錄",
  },
  "Saved News": {
    fr: "Articles enregistrés", es: "Noticias guardadas", pt: "Notícias salvas", de: "Gespeicherte News",
    it: "Notizie salvate", nl: "Opgeslagen nieuws", pl: "Zapisane wiadomości", ru: "Сохранённые новости",
    tr: "Kaydedilen Haberler", ar: "الأخبار المحفوظة", hi: "सहेजे गए समाचार", bn: "সংরক্ষিত সংবাদ",
    ur: "محفوظ شدہ خبریں", id: "Berita Tersimpan", ms: "Berita Disimpan", vi: "Tin đã lưu",
    th: "ข่าวที่บันทึก", ja: "保存済みニュース", ko: "저장된 뉴스",
    "zh-CN": "收藏的新闻", "zh-TW": "收藏的新聞",
  },
  "Saved Videos": {
    fr: "Vidéos enregistrées", es: "Videos guardados", pt: "Vídeos salvos", de: "Gespeicherte Videos",
    it: "Video salvati", nl: "Opgeslagen video's", pl: "Zapisane wideo", ru: "Сохранённые видео",
    tr: "Kaydedilen Videolar", ar: "الفيديوهات المحفوظة", hi: "सहेजे गए वीडियो", bn: "সংরক্ষিত ভিডিও",
    ur: "محفوظ شدہ ویڈیوز", id: "Video Tersimpan", ms: "Video Disimpan", vi: "Video đã lưu",
    th: "วิดีโอที่บันทึก", ja: "保存済み動画", ko: "저장된 동영상",
    "zh-CN": "收藏的视频", "zh-TW": "收藏的影片",
  },
  "Delete account": {
    fr: "Supprimer le compte", es: "Eliminar cuenta", pt: "Excluir conta", de: "Konto löschen",
    it: "Elimina account", nl: "Account verwijderen", pl: "Usuń konto", ru: "Удалить аккаунт",
    tr: "Hesabı sil", ar: "حذف الحساب", hi: "खाता हटाएं", bn: "অ্যাকাউন্ট মুছুন",
    ur: "اکاؤنٹ حذف کریں", id: "Hapus akun", ms: "Padam akaun", vi: "Xóa tài khoản",
    th: "ลบบัญชี", ja: "アカウントを削除", ko: "계정 삭제",
    "zh-CN": "删除账号", "zh-TW": "刪除帳號",
  },
  "Account Danger Zone": {
    fr: "Zone de danger du compte", es: "Zona de peligro de cuenta", pt: "Zona de risco da conta", de: "Konto-Gefahrenzone",
    it: "Zona pericolosa account", nl: "Gevarenzone account", pl: "Strefa zagrożenia konta", ru: "Опасная зона аккаунта",
    tr: "Hesap Tehlike Bölgesi", ar: "منطقة الخطر للحساب", hi: "खाता जोखिम क्षेत्र", bn: "অ্যাকাউন্ট ঝুঁকিপূর্ণ অঞ্চল",
    ur: "اکاؤنٹ خطرہ زون", id: "Zona Berbahaya Akun", ms: "Zon Bahaya Akaun", vi: "Vùng nguy hiểm tài khoản",
    th: "เขตอันตรายของบัญชี", ja: "アカウント危険操作", ko: "계정 위험 구역",
    "zh-CN": "账号危险操作区", "zh-TW": "帳號危險操作區",
  },
  "Edit": {
    fr: "Modifier", es: "Editar", pt: "Editar", de: "Bearbeiten",
    it: "Modifica", nl: "Bewerken", pl: "Edytuj", ru: "Изменить",
    tr: "Düzenle", ar: "تعديل", hi: "संपादित करें", bn: "সম্পাদনা",
    ur: "ترمیم", id: "Edit", ms: "Edit", vi: "Chỉnh sửa",
    th: "แก้ไข", ja: "編集", ko: "편집",
    "zh-CN": "编辑", "zh-TW": "編輯",
  },
  "Manage": {
    fr: "Gérer", es: "Gestionar", pt: "Gerenciar", de: "Verwalten",
    it: "Gestisci", nl: "Beheren", pl: "Zarządzaj", ru: "Управление",
    tr: "Yönet", ar: "إدارة", hi: "प्रबंधित करें", bn: "পরিচালনা",
    ur: "انتظام", id: "Kelola", ms: "Urus", vi: "Quản lý",
    th: "จัดการ", ja: "管理", ko: "관리",
    "zh-CN": "管理", "zh-TW": "管理",
  },
  "Next": {
    fr: "Suivant", es: "Siguiente", pt: "Próximo", de: "Weiter",
    it: "Avanti", nl: "Volgende", pl: "Dalej", ru: "Далее",
    tr: "İleri", ar: "التالي", hi: "अगला", bn: "পরবর্তী",
    ur: "اگلا", id: "Berikutnya", ms: "Seterusnya", vi: "Tiếp theo",
    th: "ถัดไป", ja: "次へ", ko: "다음",
    "zh-CN": "下一步", "zh-TW": "下一步",
  },
  "Done": {
    fr: "Terminé", es: "Listo", pt: "Concluído", de: "Fertig",
    it: "Fatto", nl: "Klaar", pl: "Gotowe", ru: "Готово",
    tr: "Bitti", ar: "تم", hi: "पूर्ण", bn: "সম্পন্ন",
    ur: "مکمل", id: "Selesai", ms: "Selesai", vi: "Xong",
    th: "เสร็จสิ้น", ja: "完了", ko: "완료",
    "zh-CN": "完成", "zh-TW": "完成",
  },
  "Get Started": {
    fr: "Commencer", es: "Comenzar", pt: "Começar", de: "Loslegen",
    it: "Inizia", nl: "Aan de slag", pl: "Rozpocznij", ru: "Начать",
    tr: "Başla", ar: "ابدأ الآن", hi: "शुरू करें", bn: "শুরু করুন",
    ur: "شروع کریں", id: "Mulai", ms: "Mula", vi: "Bắt đầu",
    th: "เริ่มต้นใช้งาน", ja: "はじめる", ko: "시작하기",
    "zh-CN": "立即开始", "zh-TW": "立即開始",
  },
  "Sign In": {
    fr: "Se connecter", es: "Iniciar sesión", pt: "Entrar", de: "Anmelden",
    it: "Accedi", nl: "Inloggen", pl: "Zaloguj się", ru: "Войти",
    tr: "Giriş Yap", ar: "تسجيل الدخول", hi: "साइन इन", bn: "সাইন ইন",
    ur: "سائن ان", id: "Masuk", ms: "Log Masuk", vi: "Đăng nhập",
    th: "ลงชื่อเข้าใช้", ja: "サインイン", ko: "로그인",
    "zh-CN": "登录", "zh-TW": "登入",
  },
  "Sign Up": {
    fr: "S'inscrire", es: "Registrarse", pt: "Cadastrar-se", de: "Registrieren",
    it: "Registrati", nl: "Aanmelden", pl: "Zarejestruj się", ru: "Регистрация",
    tr: "Kayıt Ol", ar: "إنشاء حساب", hi: "साइन अप", bn: "সাইন আপ",
    ur: "سائن اپ", id: "Daftar", ms: "Daftar", vi: "Đăng ký",
    th: "สมัครสมาชิก", ja: "新規登録", ko: "회원가입",
    "zh-CN": "注册", "zh-TW": "註冊",
  },
  "Continue with Google": {
    fr: "Continuer avec Google", es: "Continuar con Google", pt: "Continuar com o Google", de: "Mit Google fortfahren",
    it: "Continua con Google", nl: "Doorgaan met Google", pl: "Kontynuuj przez Google", ru: "Продолжить с Google",
    tr: "Google ile devam et", ar: "المتابعة باستخدام Google", hi: "Google के साथ जारी रखें", bn: "Google দিয়ে চালিয়ে যান",
    ur: "Google کے ساتھ جاری رکھیں", id: "Lanjutkan dengan Google", ms: "Teruskan dengan Google", vi: "Tiếp tục với Google",
    th: "ดำเนินการต่อด้วย Google", ja: "Googleで続行", ko: "Google로 계속하기",
    "zh-CN": "使用 Google 继续", "zh-TW": "使用 Google 繼續",
  },
  "Continue with Apple": {
    fr: "Continuer avec Apple", es: "Continuar con Apple", pt: "Continuar com a Apple", de: "Mit Apple fortfahren",
    it: "Continua con Apple", nl: "Doorgaan met Apple", pl: "Kontynuuj przez Apple", ru: "Продолжить с Apple",
    tr: "Apple ile devam et", ar: "المتابعة باستخدام Apple", hi: "Apple के साथ जारी रखें", bn: "Apple দিয়ে চালিয়ে যান",
    ur: "Apple کے ساتھ جاری رکھیں", id: "Lanjutkan dengan Apple", ms: "Teruskan dengan Apple", vi: "Tiếp tục với Apple",
    th: "ดำเนินการต่อด้วย Apple", ja: "Appleで続行", ko: "Apple로 계속하기",
    "zh-CN": "使用 Apple 继续", "zh-TW": "使用 Apple 繼續",
  },
  "Notifications": {
    fr: "Notifications", es: "Notificaciones", pt: "Notificações", de: "Benachrichtigungen",
    it: "Notifiche", nl: "Meldingen", pl: "Powiadomienia", ru: "Уведомления",
    tr: "Bildirimler", ar: "الإشعارات", hi: "सूचनाएं", bn: "বিজ্ঞপ্তি",
    ur: "اطلاعات", id: "Notifikasi", ms: "Pemberitahuan", vi: "Thông báo",
    th: "การแจ้งเตือน", ja: "通知", ko: "알림",
    "zh-CN": "通知", "zh-TW": "通知",
  },
  "Enable Notifications": {
    fr: "Activer les notifications", es: "Activar notificaciones", pt: "Ativar notificações", de: "Benachrichtigungen aktivieren",
    it: "Attiva notifiche", nl: "Meldingen inschakelen", pl: "Włącz powiadomienia", ru: "Включить уведомления",
    tr: "Bildirimleri Etkinleştir", ar: "تفعيل الإشعارات", hi: "सूचनाएं सक्षम करें", bn: "বিজ্ঞপ্তি চালু করুন",
    ur: "اطلاعات فعال کریں", id: "Aktifkan Notifikasi", ms: "Dayakan Pemberitahuan", vi: "Bật thông báo",
    th: "เปิดการแจ้งเตือน", ja: "通知を有効にする", ko: "알림 활성화",
    "zh-CN": "开启通知", "zh-TW": "開啟通知",
  },
  "Followed Teams Only": {
    fr: "Équipes suivies uniquement", es: "Solo equipos seguidos", pt: "Apenas times seguidos", de: "Nur gefolgte Teams",
    it: "Solo squadre seguite", nl: "Alleen gevolgde teams", pl: "Tylko obserwowane drużyny", ru: "Только избранные команды",
    tr: "Yalnızca Takip Edilen Takımlar", ar: "الفرق المتابعة فقط", hi: "केवल फ़ॉलो की गई टीमें", bn: "শুধুমাত্র অনুসরণ করা দল",
    ur: "صرف فالو کی گئی ٹیمیں", id: "Hanya Tim Diikuti", ms: "Pasukan Diikuti Sahaja", vi: "Chỉ đội đang theo dõi",
    th: "เฉพาะทีมที่ติดตาม", ja: "フォロー中のチームのみ", ko: "팔로우한 팀만",
    "zh-CN": "仅关注的球队", "zh-TW": "僅關注的球隊",
  },
  "Match Events": {
    fr: "Événements du match", es: "Eventos del partido", pt: "Eventos da partida", de: "Spielereignisse",
    it: "Eventi partita", nl: "Wedstrijdgebeurtenissen", pl: "Zdarzenia meczowe", ru: "События матча",
    tr: "Maç Olayları", ar: "أحداث المباراة", hi: "मैच की घटनाएं", bn: "ম্যাচের ঘটনাবলী",
    ur: "میچ کے واقعات", id: "Kejadian Pertandingan", ms: "Peristiwa Perlawanan", vi: "Diễn biến trận đấu",
    th: "เหตุการณ์ในเกม", ja: "試合イベント", ko: "경기 이벤트",
    "zh-CN": "比赛事件", "zh-TW": "比賽事件",
  },
  "Match Statistics": {
    fr: "Statistiques du match", es: "Estadísticas del partido", pt: "Estatísticas da partida", de: "Spielstatistiken",
    it: "Statistiche partita", nl: "Wedstrijdstatistieken", pl: "Statystyki meczu", ru: "Статистика матча",
    tr: "Maç İstatistikleri", ar: "إحصائيات المباراة", hi: "मैच के आंकड़े", bn: "ম্যাচ পরিসংখ্যান",
    ur: "میچ کے اعدادوشمار", id: "Statistik Pertandingan", ms: "Statistik Perlawanan", vi: "Thống kê trận đấu",
    th: "สถิติการแข่งขัน", ja: "試合統計", ko: "경기 통계",
    "zh-CN": "比赛统计", "zh-TW": "比賽統計",
  },
  "Possession": {
    fr: "Possession", es: "Posesión", pt: "Posse de bola", de: "Ballbesitz",
    it: "Possesso palla", nl: "Balbezit", pl: "Posiadanie piłki", ru: "Владение мячом",
    tr: "Topla Oynama", ar: "الاستحواذ", hi: "कब्ज़ा", bn: "বল দখল",
    ur: "بال پوزیشن", id: "Penguasaan Bola", ms: "Penguasaan Bola", vi: "Kiểm soát bóng",
    th: "ครองบอล", ja: "支配率", ko: "점유율",
    "zh-CN": "控球率", "zh-TW": "控球率",
  },
  "Shots": {
    fr: "Tirs", es: "Remates", pt: "Finalizações", de: "Schüsse",
    it: "Tiri", nl: "Schoten", pl: "Strzały", ru: "Удары",
    tr: "Şutlar", ar: "التسديدات", hi: "शॉट्स", bn: "শট",
    ur: "شاٹس", id: "Tembakan", ms: "Percubaan", vi: "Sút bóng",
    th: "ยิง", ja: "シュート", ko: "슈팅",
    "zh-CN": "射门", "zh-TW": "射門",
  },
  "Shots on Target": {
    fr: "Tirs cadrés", es: "Remates al arco", pt: "Chutes no gol", de: "Torschüsse",
    it: "Tiri in porta", nl: "Schoten op doel", pl: "Strzały celne", ru: "Удары в створ",
    tr: "İsabetli Şut", ar: "تسديدات على المرمى", hi: "लक्ष्य पर शॉट", bn: "লক্ষ্যে শট",
    ur: "ہدف پر شاٹس", id: "Tembakan Tepat Sasaran", ms: "Percubaan Tepat", vi: "Sút trúng đích",
    th: "ยิงเข้ากรอบ", ja: "枠内シュート", ko: "유효 슈팅",
    "zh-CN": "射正", "zh-TW": "射正",
  },
  "Expected Goals (xG)": {
    fr: "Buts attendus (xG)", es: "Goles esperados (xG)", pt: "Gols esperados (xG)", de: "Erwartete Tore (xG)",
    it: "Gol attesi (xG)", nl: "Verwachte doelpunten (xG)", pl: "Oczekiwane gole (xG)", ru: "Ожидаемые голы (xG)",
    tr: "Gol Beklentisi (xG)", ar: "الأهداف المتوقعة (xG)", hi: "अपेक्षित गोल (xG)", bn: "প্রত্যাশিত গোল (xG)",
    ur: "متوقع گولز (xG)", id: "Ekspektasi Gol (xG)", ms: "Jangkaan Gol (xG)", vi: "Bàn thắng kỳ vọng (xG)",
    th: "ประตูที่คาดหวัง (xG)", ja: "ゴール期待値 (xG)", ko: "기대 득점 (xG)",
    "zh-CN": "预期进球 (xG)", "zh-TW": "預期進球 (xG)",
  },
  "Accurate Passes": {
    fr: "Passes précises", es: "Pases precisos", pt: "Passes certos", de: "Präzise Pässe",
    it: "Passaggi riusciti", nl: "Nauwkeurige passes", pl: "Celne podania", ru: "Точные передачи",
    tr: "İsabetli Pas", ar: "تمريرات دقيقة", hi: "सटीक पास", bn: "সঠিক পাস",
    ur: "درست پاسز", id: "Umpan Akurat", ms: "Hantaran Tepat", vi: "Chuyền chính xác",
    th: "ส่งบอลแม่นยำ", ja: "パス成功", ko: "패스 성공",
    "zh-CN": "精准传球", "zh-TW": "精準傳球",
  },
  "Corners": {
    fr: "Corners", es: "Saques de esquina", pt: "Escanteios", de: "Ecken",
    it: "Calci d'angolo", nl: "Hoekschoppen", pl: "Rzuty rożne", ru: "Угловые",
    tr: "Korner", ar: "ركلات ركنية", hi: "कॉर्नर", bn: "কর্নার",
    ur: "کارنرز", id: "Tendangan Sudut", ms: "Sepakan Sudut", vi: "Phạt góc",
    th: "เตะมุม", ja: "コーナーキック", ko: "코너킥",
    "zh-CN": "角球", "zh-TW": "角球",
  },
  "Fouls": {
    fr: "Fautes", es: "Faltas", pt: "Faltas", de: "Fouls",
    it: "Falli", nl: "Overtredingen", pl: "Faule", ru: "Фолы",
    tr: "Fauller", ar: "أخطاء", hi: "फाउल", bn: "ফাউল",
    ur: "فاؤلز", id: "Pelanggaran", ms: "Kesalahan", vi: "Phạm lỗi",
    th: "ฟาวล์", ja: "ファウル", ko: "파울",
    "zh-CN": "犯规", "zh-TW": "犯規",
  },
  "Yellow Cards": {
    fr: "Cartons jaunes", es: "Tarjetas amarillas", pt: "Cartões amarelos", de: "Gelbe Karten",
    it: "Cartellini gialli", nl: "Gele kaarten", pl: "Żółte kartki", ru: "Жёлтые карточки",
    tr: "Sarı Kartlar", ar: "البطاقات الصفراء", hi: "पीले कार्ड", bn: "হলুদ কার্ড",
    ur: "پیلا کارڈ", id: "Kartu Kuning", ms: "Kad Kuning", vi: "Thẻ vàng",
    th: "ใบเหลือง", ja: "イエローカード", ko: "옐로카드",
    "zh-CN": "黄牌", "zh-TW": "黃牌",
  },
  "Red Cards": {
    fr: "Cartons rouges", es: "Tarjetas rojas", pt: "Cartões vermelhos", de: "Rote Karten",
    it: "Cartellini rossi", nl: "Rode kaarten", pl: "Czerwone kartki", ru: "Красные карточки",
    tr: "Kırmızı Kartlar", ar: "البطاقات الحمراء", hi: "लाल कार्ड", bn: "লাল কার্ড",
    ur: "سرخ کارڈ", id: "Kartu Merah", ms: "Kad Merah", vi: "Thẻ đỏ",
    th: "ใบแดง", ja: "レッドカード", ko: "레드카드",
    "zh-CN": "红牌", "zh-TW": "紅牌",
  },
  "Offsides": {
    fr: "Hors-jeu", es: "Fueras de juego", pt: "Impedimentos", de: "Abseits",
    it: "Fuorigioco", nl: "Buitenspel", pl: "Spalone", ru: "Офсайды",
    tr: "Ofsayt", ar: "تسلل", hi: "ऑफसाइड", bn: "অফসাইড",
    ur: "آف سائیڈ", id: "Offside", ms: "Ofsaid", vi: "Việt vị",
    th: "ล้ำหน้า", ja: "オフサイド", ko: "오프사이드",
    "zh-CN": "越位", "zh-TW": "越位",
  },
  "Topic": {
    fr: "Sujet", es: "Tema", pt: "Tópico", de: "Thema",
    it: "Argomento", nl: "Onderwerp", pl: "Temat", ru: "Тема",
    tr: "Konu", ar: "الموضوع", hi: "विषय", bn: "বিষয়",
    ur: "موضوع", id: "Topik", ms: "Topik", vi: "Chủ đề",
    th: "หัวข้อ", ja: "トピック", ko: "주제",
    "zh-CN": "话题", "zh-TW": "話題",
  },
  "You May Like": {
    fr: "Vous aimerez aussi", es: "Te puede interesar", pt: "Você pode gostar", de: "Das könnte dir gefallen",
    it: "Potrebbe piacerti", nl: "Misschien vind je dit leuk", pl: "Może Ci się spodobać", ru: "Вам может понравиться",
    tr: "Bunları da beğenebilirsin", ar: "قد يعجبك أيضًا", hi: "आपको यह पसंद आ सकता है", bn: "আপনার পছন্দ হতে পারে",
    ur: "آپ کو یہ پسند آ سکتا ہے", id: "Mungkin Anda Suka", ms: "Anda Mungkin Suka", vi: "Có thể bạn thích",
    th: "คุณอาจชอบ", ja: "おすすめ", ko: "추천 콘텐츠",
    "zh-CN": "猜你喜欢", "zh-TW": "猜你喜歡",
  },
  "Comment": {
    fr: "Commenter", es: "Comentar", pt: "Comentar", de: "Kommentieren",
    it: "Commenta", nl: "Reageren", pl: "Skomentuj", ru: "Комментировать",
    tr: "Yorum yap", ar: "تعليق", hi: "टिप्पणी करें", bn: "মন্তব্য করুন",
    ur: "تبصرہ کریں", id: "Komentar", ms: "Komen", vi: "Bình luận",
    th: "แสดงความคิดเห็น", ja: "コメント", ko: "댓글",
    "zh-CN": "评论", "zh-TW": "評論",
  },
  "Comments": {
    fr: "Commentaires", es: "Comentarios", pt: "Comentários", de: "Kommentare",
    it: "Commenti", nl: "Reacties", pl: "Komentarze", ru: "Комментарии",
    tr: "Yorumlar", ar: "التعليقات", hi: "टिप्पणियां", bn: "মন্তব্যসমূহ",
    ur: "تبصرے", id: "Komentar", ms: "Komen", vi: "Bình luận",
    th: "ความคิดเห็น", ja: "コメント", ko: "댓글",
    "zh-CN": "评论", "zh-TW": "評論",
  },
  "No stories found": {
    fr: "Aucun article trouvé", es: "No se encontraron noticias", pt: "Nenhuma notícia encontrada", de: "Keine Artikel gefunden",
    it: "Nessuna notizia trovata", nl: "Geen artikelen gevonden", pl: "Nie znaleziono artykułów", ru: "Статьи не найдены",
    tr: "Haber bulunamadı", ar: "لم يتم العثور على أخبار", hi: "कोई समाचार नहीं मिला", bn: "কোনো সংবাদ পাওয়া যায়নি",
    ur: "کوئی خبر نہیں ملی", id: "Tidak ada berita ditemukan", ms: "Tiada berita ditemui", vi: "Không tìm thấy bài viết",
    th: "ไม่พบข่าว", ja: "記事が見つかりません", ko: "기사를 찾을 수 없습니다",
    "zh-CN": "未找到相关新闻", "zh-TW": "未找到相關新聞",
  },
  "Starting Lineups & Bench": {
    fr: "Compos de départ et banc", es: "Alineaciones y banquillo", pt: "Escalações e banco", de: "Startaufstellung & Bank",
    it: "Formazioni ufficiali e panchina", nl: "Basisopstellingen & Bank", pl: "Składy i ławka rezerwowych", ru: "Стартовые составы и запасные",
    tr: "İlk 11'ler ve Yedekler", ar: "التشكيلة الأساسية والبدلاء", hi: "शुरुआती लाइनअप और बेंच", bn: "মূল একাদশ ও বেঞ্চ",
    ur: "اسٹارٹنگ لائن اپ اور بینچ", id: "Susunan Pemain & Cadangan", ms: "Kesebelasan Utama & Simpanan", vi: "Đội hình ra sân & Dự bị",
    th: "รายชื่อตัวจริงและตัวสำรอง", ja: "スターティングメンバー＆控え", ko: "선발 명단 및 후보",
    "zh-CN": "首发阵容与替补", "zh-TW": "先發陣容與替補",
  },
  "Substitutes": {
    fr: "Remplaçants", es: "Suplentes", pt: "Reservas", de: "Ersatzbank",
    it: "Panchina", nl: "Wisselspelers", pl: "Rezerwowi", ru: "Запасные",
    tr: "Yedekler", ar: "البدلاء", hi: "सब्सटीट्यूट", bn: "বদলি খেলোয়াড়",
    ur: "متبادل کھلاڑی", id: "Pemain Pengganti", ms: "Pemain Simpanan", vi: "Dự bị",
    th: "ตัวสำรอง", ja: "控え選手", ko: "교체 선수",
    "zh-CN": "替补席", "zh-TW": "替補席",
  },
  "Teams You Follow": {
    fr: "Équipes suivies", es: "Equipos que sigues", pt: "Times que você segue", de: "Gefolgte Teams",
    it: "Squadre seguite", nl: "Gevolgde teams", pl: "Obserwowane drużyny", ru: "Отслеживаемые команды",
    tr: "Takip Ettiğin Takımlar", ar: "الفرق التي تتابعها", hi: "आपके द्वारा फ़ॉलो की गई टीमें", bn: "আপনার অনুসরণ করা দল",
    ur: "آپ کی فالو کردہ ٹیمیں", id: "Tim yang Diikuti", ms: "Pasukan yang Anda Ikuti", vi: "Đội bạn theo dõi",
    th: "ทีมที่คุณติดตาม", ja: "フォロー中のチーム", ko: "팔로우한 팀",
    "zh-CN": "关注的球队", "zh-TW": "關注的球隊",
  },
  "Players You Follow": {
    fr: "Joueurs suivis", es: "Jugadores que sigues", pt: "Jogadores que você segue", de: "Gefolgte Spieler",
    it: "Giocatori seguiti", nl: "Gevolgde spelers", pl: "Obserwowani zawodnicy", ru: "Отслеживаемые игроки",
    tr: "Takip Ettiğin Oyuncular", ar: "اللاعبون الذين تتابعهم", hi: "आपके द्वारा फ़ॉलो किए गए खिलाड़ी", bn: "আপনার অনুসরণ করা খেলোয়াড়",
    ur: "آپ کے فالو کردہ کھلاڑی", id: "Pemain yang Diikuti", ms: "Pemain yang Anda Ikuti", vi: "Cầu thủ bạn theo dõi",
    th: "นักเตะที่คุณติดตาม", ja: "フォロー中の選手", ko: "팔로우한 선수",
    "zh-CN": "关注的球员", "zh-TW": "關注的球員",
  },
  "Save Image": {
    fr: "Enregistrer l'image", es: "Guardar imagen", pt: "Salvar imagem", de: "Bild speichern",
    it: "Salva immagine", nl: "Afbeelding opslaan", pl: "Zapisz obraz", ru: "Сохранить фото",
    tr: "Görseli Kaydet", ar: "حفظ الصورة", hi: "छवि सहेजें", bn: "ছবি সংরক্ষণ করুন",
    ur: "تصویر محفوظ کریں", id: "Simpan Gambar", ms: "Simpan Imej", vi: "Lưu hình ảnh",
    th: "บันทึกรูปภาพ", ja: "画像を保存", ko: "이미지 저장",
    "zh-CN": "保存图片", "zh-TW": "儲存圖片",
  },
  "Connect With": {
    fr: "Connectez-vous à", es: "Conéctate con", pt: "Conecte-se com", de: "Verbinde dich mit",
    it: "Connettiti con", nl: "Verbind met", pl: "Połącz się z", ru: "Присоединяйтесь к",
    tr: "Bağlan", ar: "تواصل مع", hi: "जुड़ें", bn: "যুক্ত হোন",
    ur: "جڑیں", id: "Terhubung Dengan", ms: "Berhubung Dengan", vi: "Kết nối với",
    th: "เชื่อมต่อกับ", ja: "つながろう", ko: "함께하세요",
    "zh-CN": "加入我们", "zh-TW": "加入我們",
  },
  "Your Football": {
    fr: "Votre passion", es: "Tu pasión del", pt: "Sua paixão", de: "Deiner Fußball",
    it: "La tua passione", nl: "Jouw voetbal", pl: "Twoją piłkarską", ru: "Вашим футбольным",
    tr: "Futbol", ar: "عالم كرة القدم", hi: "आपके फ़ुटबॉल", bn: "আপনার ফুটবল",
    ur: "آپ کے فٹبال", id: "Komunitas Sepak Bola", ms: "Komuniti Bola Sepak", vi: "Cộng đồng bóng đá",
    th: "ฟุตบอลของคุณ", ja: "あなたのサッカー", ko: "당신의 축구",
    "zh-CN": "你的足球", "zh-TW": "你的足球",
  },
  "Community": {
    fr: "Communauté", es: "Comunidad", pt: "Comunidade", de: "Community",
    it: "Community", nl: "Community", pl: "Społecznością", ru: "Сообществом",
    tr: "Topluluğun", ar: "مجتمعك", hi: "समुदाय", bn: "কমিউনিটি",
    ur: "کمیونٹی", id: "Anda", ms: "Anda", vi: "Của bạn",
    th: "คอมมูนิตี้", ja: "コミュニティ", ko: "커뮤니티",
    "zh-CN": "社区", "zh-TW": "社群",
  },
  "Follow your favorite teams, players and get the latest updates, news and matches.": {
    fr: "Suivez vos équipes et joueurs préférés pour recevoir actus et matchs en direct.",
    es: "Sigue a tus equipos y jugadores favoritos para ver noticias y partidos al instante.",
    pt: "Siga seus times e jogadores favoritos e receba notícias e jogos em tempo real.",
    de: "Folge deinen Lieblingsteams und Spielern für aktuelle News und Spiele.",
    it: "Segui le tue squadre e giocatori preferiti per notizie e partite in tempo reale.",
    nl: "Volg je favoriete teams en spelers voor het laatste nieuws en wedstrijden.",
    pl: "Obserwuj ulubione drużyny i piłkarzy, aby otrzymywać najnowsze wieści i mecze.",
    ru: "Подписывайтесь на любимые команды и игроков ради свежих новостей и матчей.",
    tr: "Favori takımlarını ve oyuncularını takip et, en son haberleri ve maçları kaçırma.",
    ar: "تابع فرقك ولاعبيك المفضلين للحصول على أحدث الأخبار والمباريات.",
    hi: "ताज़ा अपडेट, समाचार और मैच पाने के लिए अपनी पसंदीदा टीमों और खिलाड़ियों को फ़ॉलो करें।",
    bn: "সর্বশেষ আপডেট, সংবাদ ও ম্যাচ পেতে আপনার প্রিয় দল ও খেলোয়াড়দের অনুসরণ করুন।",
    ur: "تازہ ترین اپ ڈیٹس، خبروں اور میچوں کے لیے اپنی پسندیدہ ٹیموں اور کھلاڑیوں کو فالو کریں۔",
    id: "Ikuti tim dan pemain favorit Anda untuk berita dan pertandingan terbaru.",
    ms: "Ikuti pasukan dan pemain kegemaran anda untuk berita dan perlawanan terkini.",
    vi: "Theo dõi đội bóng và cầu thủ yêu thích để nhận tin tức và lịch thi đấu mới nhất.",
    th: "ติดตามทีมและนักเตะที่คุณชื่นชอบเพื่อรับข่าวสารและผลการแข่งขันล่าสุด",
    ja: "お気に入りのチームや選手をフォローして最新ニュースや試合をチェックしよう。",
    ko: "좋아하는 팀과 선수를 팔로우하고 최신 뉴스와 경기 소식을 받아보세요.",
    "zh-CN": "关注你喜爱的球队和球员，获取最新资讯、新闻与赛程。",
    "zh-TW": "關注你喜愛的球隊和球員，獲取最新資訊、新聞與賽程。",
  },
};

const NEWS_TABLE = {
  "Alan Shearer: Ronaldo can still score, but Portugal's future is better without him": {
    fr: "Alan Shearer : Ronaldo peut encore marquer, mais l'avenir du Portugal est meilleur sans lui",
    es: "Alan Shearer: Ronaldo aún puede marcar, pero el futuro de Portugal es mejor sin él",
    pt: "Alan Shearer: Ronaldo ainda pode marcar, mas o futuro de Portugal é melhor sem ele",
    de: "Alan Shearer: Ronaldo kann noch treffen, aber Portugals Zukunft ist ohne ihn besser",
    it: "Alan Shearer: Ronaldo può ancora segnare, ma il futuro del Portogallo è migliore senza di lui",
    nl: "Alan Shearer: Ronaldo kan nog scoren, maar de toekomst van Portugal is beter zonder hem",
    pl: "Alan Shearer: Ronaldo wciąż może strzelać, ale przyszłość Portugalii jest lepsza bez niego",
    ru: "Алан Ширер: Роналду всё ещё может забивать, но будущее Португалии лучше без него",
    tr: "Alan Shearer: Ronaldo hâlâ gol atabilir ama Portekiz'in geleceği onsuz daha iyi",
    ar: "آلان شيرر: رونالدو ما زال يسجل، لكن مستقبل البرتغال أفضل بدونه",
    hi: "एलन शियरर: रोनाल्डो अब भी गोल कर सकते हैं, लेकिन पुर्तगाल का भविष्य उनके बिना बेहतर है",
    bn: "অ্যালান শিয়ারার: রোনালদো এখনও গোল করতে পারেন, তবে তাকে ছাড়াই পর্তুগালের ভবিষ্যৎ ভালো",
    ur: "ایلن شیئرر: رونالڈو اب بھی گول کر سکتے ہیں، لیکن پرتگال کا مستقبل ان کے بغیر بہتر ہے",
    id: "Alan Shearer: Ronaldo masih bisa mencetak gol, tetapi masa depan Portugal lebih baik tanpanya",
    ms: "Alan Shearer: Ronaldo masih boleh menjaringkan gol, tetapi masa depan Portugal lebih baik tanpanya",
    vi: "Alan Shearer: Ronaldo vẫn có thể ghi bàn, nhưng tương lai Bồ Đào Nha sẽ tốt hơn nếu thiếu anh",
    th: "อลัน เชียเรอร์: โรนัลโด้ยังยิงประตูได้ แต่อนาคตของโปรตุเกสจะดีกว่าหากไม่มีเขา",
    ja: "アラン・シアラー：ロナウドはまだ得点できるが、ポルトガルの未来は彼なしの方が良い",
    ko: "앨런 시어러: 호날두는 여전히 득점할 수 있지만 포르투갈의 미래는 그 없이 더 낫다",
    "zh-CN": "阿兰·希勒：C罗依然能进球，但没有他葡萄牙的未来会更好",
    "zh-TW": "阿蘭·希勒：C羅依然能進球，但沒有他葡萄牙的未來會更好",
  },
  "Roma 4-2 Cagliari: Mora & Malen score quick-fire two goals in last moment": {
    fr: "Roma 4-2 Cagliari : Mora et Malen marquent deux buts rapides dans les derniers instants",
    es: "Roma 4-2 Cagliari: Mora y Malen marcan dos goles rápidos en el último instante",
    pt: "Roma 4-2 Cagliari: Mora e Malen marcam dois gols rápidos no último instante",
    de: "Roma 4-2 Cagliari: Mora & Malen erzielen in letzter Minute einen schnellen Doppelschlag",
    it: "Roma 4-2 Cagliari: Mora e Malen segnano due gol rapidissimi nel finale",
    nl: "Roma 4-2 Cagliari: Mora en Malen scoren twee snelle doelpunten in de slotfase",
    pl: "Roma 4-2 Cagliari: Mora i Malen strzelają dwa szybkie gole w końcówce",
    ru: "Рома 4-2 Кальяри: Мора и Мален забили два быстрых гола в концовке",
    tr: "Roma 4-2 Cagliari: Mora ve Malen son anlarda peş peşe iki gol attı",
    ar: "روما 4-2 كالياري: مورا ومالين يسجلان هدفين سريعين في اللحظات الأخيرة",
    hi: "रोमा 4-2 कैग्लियारी: मोरा और मालेन ने आखिरी पलों में लगातार दो गोल दागे",
    bn: "রোমা ৪-২ কালিয়ারি: শেষ মুহূর্তে মোরা ও ম্যালেনের দ্রুত জোড়া গোল",
    ur: "روما 4-2 کالیاری: مورا اور مالن کے آخری لمحات میں دو تیز گول",
    id: "Roma 4-2 Cagliari: Mora & Malen cetak dua gol cepat di menit akhir",
    ms: "Roma 4-2 Cagliari: Mora & Malen jaringkan dua gol pantas di saat akhir",
    vi: "Roma 4-2 Cagliari: Mora & Malen ghi liền hai bàn thắng chớp nhoáng phút cuối",
    th: "โรม่า 4-2 กายารี่: โมรา และ มาเลน ซัดสองประตูรวดช่วงท้ายเกม",
    ja: "ローマ 4-2 カリアリ：モラ＆マレンが土壇場で連続2ゴール",
    ko: "로마 4-2 칼리아리: 모라와 말렌, 경기 막판 연속골 폭발",
    "zh-CN": "罗马 4-2 卡利亚里：莫拉与马伦最后时刻闪电连入两球",
    "zh-TW": "羅馬 4-2 卡利亞里：莫拉與馬倫最後時刻閃電連入兩球",
  },
  "Champions League quarter-final draw: Real Madrid face Arsenal in blockbuster tie": {
    fr: "Tirage des quarts de Ligue des champions : le Real Madrid face à Arsenal dans un choc géant",
    es: "Sorteo de cuartos de Champions: el Real Madrid se enfrenta al Arsenal en un duelo estelar",
    pt: "Sorteio das quartas da Champions: Real Madrid enfrenta o Arsenal em duelo gigante",
    de: "Champions-League-Viertelfinale: Real Madrid trifft in Kracher-Duell auf Arsenal",
    it: "Sorteggio quarti di Champions: il Real Madrid affronta l'Arsenal in una sfida stellare",
    nl: "Loting kwartfinale Champions League: Real Madrid treft Arsenal in topaffiche",
    pl: "Losowanie ćwierćfinału Ligi Mistrzów: Real Madryt zagra z Arsenalem",
    ru: "Жеребьёвка 1/4 финала Лиги чемпионов: Реал Мадрид сыграет с Арсеналом",
    tr: "Şampiyonlar Ligi çeyrek final kura çekimi: Real Madrid dev eşleşmede Arsenal ile karşılaşacak",
    ar: "قرعة ربع نهائي دوري أبطال أوروبا: ريال مدريد يواجه أرسنال في قمة نارية",
    hi: "चैंपियंस लीग क्वार्टर फ़ाइनल ड्रॉ: महामुकाबले में रियल मैड्रिड का सामना आर्सेनल से",
    bn: "চ্যাম্পিয়নস লিগ কোয়ার্টার ফাইনাল ড্র: মুখোমুখি রিয়াল মাদ্রিদ ও আর্সেনাল",
    ur: "چیمپئنز لیگ کوارٹر فائنل ڈرا: ریئل میڈرڈ اور آرسنل آمنے سامنے",
    id: "Undian perempat final Liga Champions: Real Madrid hadapi Arsenal di laga akbar",
    ms: "Undian suku akhir Liga Juara-Juara: Real Madrid berdepan Arsenal",
    vi: "Bốc thăm tứ kết Champions League: Real Madrid đại chiến Arsenal",
    th: "จับสลากแชมเปียนส์ลีก รอบ 8 ทีม: เรอัล มาดริด ดวล อาร์เซนอล",
    ja: "CL準々決勝組み合わせ抽選：レアル・マドリードがアーセナルと激突",
    ko: "챔피언스리그 8강 대진: 레알 마드리드 vs 아스널 빅매치 성사",
    "zh-CN": "欧冠四分之一决赛抽签：皇马与阿森纳上演强强对话",
    "zh-TW": "歐冠八強抽籤：皇馬與阿森納上演強強對話",
  },
  "Premier League title race: Mikel Arteta insists Arsenal will embrace the pressure": {
    fr: "Course au titre en Premier League : Mikel Arteta assure qu'Arsenal assumera la pression",
    es: "Lucha por la Premier League: Mikel Arteta insiste en que el Arsenal abrazará la presión",
    pt: "Corrida pelo título da Premier League: Mikel Arteta garante que o Arsenal aceitará a pressão",
    de: "Premier-League-Titelrennen: Mikel Arteta betont, dass Arsenal dem Druck standhält",
    it: "Corsa al titolo di Premier League: Mikel Arteta assicura che l'Arsenal reggerà la pressione",
    nl: "Titelrace Premier League: Mikel Arteta benadrukt dat Arsenal de druk omarmt",
    pl: "Wyścig o tytuł Premier League: Mikel Arteta zapewnia, że Arsenal wytrzyma presję",
    ru: "Гонка за титул АПЛ: Микель Артета уверен, что Арсенал справится с давлением",
    tr: "Premier Lig şampiyonluk yarışı: Mikel Arteta, Arsenal'in baskıyı kucaklayacağını söyledi",
    ar: "سباق لقب الدوري الإنجليزي: ميكيل أرتيتا يؤكد أن أرسنال سيتعامل مع الضغط",
    hi: "प्रीमियर लीग खिताब की दौड़: मिकेल आर्टेटा ने कहा कि आर्सेनल दबाव का डटकर सामना करेगा",
    bn: "প্রিমিয়ার লিগ শিরোপা দৌড়: মিকেল আর্তেতা বলেন আর্সেনাল চাপ সামলাবে",
    ur: "پریمیئر لیگ ٹائٹل کی دوڑ: میکیل آرٹیٹا پراعتماد کہ آرسنل دباؤ برداشت کرے گا",
    id: "Persaingan gelar Liga Inggris: Mikel Arteta tegaskan Arsenal siap hadapi tekanan",
    ms: "Perebutan takhta Liga Perdana: Mikel Arteta yakin Arsenal mampu tangani tekanan",
    vi: "Cuộc đua vô địch Ngoại hạng Anh: Mikel Arteta khẳng định Arsenal sẵn sàng đón nhận áp lực",
    th: "ลุ้นแชมป์พรีเมียร์ลีก: มิเกล อาร์เตตา ยืนยันอาร์เซนอลพร้อมรับมือความกดดัน",
    ja: "プレミアリーグ優勝争い：アルテタ監督はアーセナルがプレッシャーを受け入れると強調",
    ko: "프리미어리그 우승 경쟁: 아르테타 감독, 아스널이 압박감을 이겨낼 것이라 강조",
    "zh-CN": "英超争冠：阿尔特塔坚称阿森纳将拥抱压力",
    "zh-TW": "英超爭冠：阿爾特塔堅稱阿森納將擁抱壓力",
  },
};

const PATTERN_RULES = [
  {
    re: /^(\d+)\s+(hour|hours|day|days|minute|minutes)\s+ago$/i,
    fn: (m, lc) => {
      const n = m[1];
      const u = m[2].toLowerCase();
      const isMin = u.startsWith("min");
      const isHour = u.startsWith("hour");
      const map = {
        fr: isMin ? `il y a ${n} min` : isHour ? `il y a ${n} h` : `il y a ${n} j`,
        es: isMin ? `hace ${n} min` : isHour ? `hace ${n} h` : `hace ${n} d`,
        pt: isMin ? `há ${n} min` : isHour ? `há ${n} h` : `há ${n} d`,
        de: isMin ? `vor ${n} Min.` : isHour ? `vor ${n} Std.` : `vor ${n} T.`,
        it: isMin ? `${n} min fa` : isHour ? `${n} ore fa` : `${n} giorni fa`,
        nl: isMin ? `${n} min. geleden` : isHour ? `${n} uur geleden` : `${n} d geleden`,
        pl: isMin ? `${n} min temu` : isHour ? `${n} godz. temu` : `${n} dn. temu`,
        ru: isMin ? `${n} мин назад` : isHour ? `${n} ч назад` : `${n} дн назад`,
        tr: isMin ? `${n} dk önce` : isHour ? `${n} sa önce` : `${n} gün önce`,
        ar: isMin ? `منذ ${n} دقيقة` : isHour ? `منذ ${n} ساعة` : `منذ ${n} يوم`,
        hi: isMin ? `${n} मिनट पहले` : isHour ? `${n} घंटे पहले` : `${n} दिन पहले`,
        bn: isMin ? `${n} মিনিট আগে` : isHour ? `${n} ঘণ্টা আগে` : `${n} দিন আগে`,
        ur: isMin ? `${n} منٹ پہلے` : isHour ? `${n} گھنٹے پہلے` : `${n} دن پہلے`,
        id: isMin ? `${n} mnt lalu` : isHour ? `${n} jam lalu` : `${n} hari lalu`,
        ms: isMin ? `${n} min lalu` : isHour ? `${n} jam lalu` : `${n} hari lalu`,
        vi: isMin ? `${n} phút trước` : isHour ? `${n} giờ trước` : `${n} ngày trước`,
        th: isMin ? `${n} นาทีที่แล้ว` : isHour ? `${n} ชั่วโมงที่แล้ว` : `${n} วันที่แล้ว`,
        ja: isMin ? `${n}分前` : isHour ? `${n}時間前` : `${n}日前`,
        ko: isMin ? `${n}분 전` : isHour ? `${n}시간 전` : `${n}일 전`,
        "zh-CN": isMin ? `${n}分钟前` : isHour ? `${n}小时前` : `${n}天前`,
        "zh-TW": isMin ? `${n}分鐘前` : isHour ? `${n}小時前` : `${n}天前`,
      };
      return map[lc];
    },
  },
  {
    re: /^(\d+)([hmd])\s+ago$/i,
    fn: (m, lc) => {
      const n = m[1];
      const u = m[2].toLowerCase();
      const map = {
        fr: `il y a ${n}${u === "d" ? "j" : u}`,
        es: `hace ${n}${u}`,
        pt: `há ${n}${u}`,
        de: `vor ${n}${u === "h" ? "Std" : u === "d" ? "T" : "Min"}`,
        it: `${n}${u} fa`,
        nl: `${n}${u} geleden`,
        pl: `${n}${u} temu`,
        ru: `${n}${u === "h" ? "ч" : u === "d" ? "д" : "м"} назад`,
        tr: `${n}${u} önce`,
        ar: `منذ ${n}${u}`,
        hi: `${n}${u} पहले`,
        bn: `${n}${u} আগে`,
        ur: `${n}${u} پہلے`,
        id: `${n}${u} lalu`,
        ms: `${n}${u} lalu`,
        vi: `${n}${u} trước`,
        th: `${n}${u} ที่แล้ว`,
        ja: `${n}${u === "h" ? "時間" : u === "d" ? "日" : "分"}前`,
        ko: `${n}${u === "h" ? "시간" : u === "d" ? "일" : "분"} 전`,
        "zh-CN": `${n}${u === "h" ? "小时" : u === "d" ? "天" : "分钟"}前`,
        "zh-TW": `${n}${u === "h" ? "小時" : u === "d" ? "天" : "分鐘"}前`,
      };
      return map[lc];
    },
  },
  {
    re: /^Kick-off:\s*(.+)$/i,
    fn: (m, lc) => ({
      fr: `Coup d'envoi : ${m[1]}`, es: `Inicio: ${m[1]}`, pt: `Início: ${m[1]}`, de: `Anstoß: ${m[1]}`,
      it: `Calcio d'inizio: ${m[1]}`, nl: `Aftrap: ${m[1]}`, pl: `Początek: ${m[1]}`, ru: `Начало: ${m[1]}`,
      tr: `Başlama: ${m[1]}`, ar: `انطلاق المباراة: ${m[1]}`, hi: `किक-ऑफ़: ${m[1]}`, bn: `কিক-অফ: ${m[1]}`,
      ur: `کک آف: ${m[1]}`, id: `Kick-off: ${m[1]}`, ms: `Sepak mula: ${m[1]}`, vi: `Bắt đầu: ${m[1]}`,
      th: `เริ่มแข่ง: ${m[1]}`, ja: `キックオフ: ${m[1]}`, ko: `킥오프: ${m[1]}`,
      "zh-CN": `开球时间：${m[1]}`, "zh-TW": `開球時間：${m[1]}`,
    })[lc],
  },
  {
    re: /^(.+?)\s+Highlights$/i,
    fn: (m, lc) => ({
      fr: `${m[1]} — Résumé`, es: `${m[1]} — Resumen`, pt: `${m[1]} — Melhores Momentos`, de: `${m[1]} — Highlights`,
      it: `${m[1]} — Sintesi`, nl: `${m[1]} — Samenvatting`, pl: `${m[1]} — Skrót`, ru: `${m[1]} — Обзор`,
      tr: `${m[1]} — Maç Özeti`, ar: `${m[1]} — ملخص المباراة`, hi: `${m[1]} — मुख्य झलकियां`, bn: `${m[1]} — হাইলাইটস`,
      ur: `${m[1]} — ہائی لائٹس`, id: `${m[1]} — Cuplikan`, ms: `${m[1]} — Sorotan`, vi: `${m[1]} — Highlights`,
      th: `${m[1]} — ไฮไลท์`, ja: `${m[1]} — ハイライト`, ko: `${m[1]} — 하이라이트`,
      "zh-CN": `${m[1]} — 精彩集锦`, "zh-TW": `${m[1]} — 精彩精華`,
    })[lc],
  },
];

// Compact multi-language word/phrase glossary for dynamic football headlines/articles/comments
const GLOSSARY = {
  fr: [["Breaking News", "Dernière minute"], ["Transfer Watch", "Suivi mercato"], ["victory", "victoire"], ["defeat", "défaite"], ["draw", "match nul"], ["goal", "but"], ["goals", "buts"], ["striker", "attaquant"], ["midfielder", "milieu"], ["defender", "défenseur"], ["goalkeeper", "gardien"], ["manager", "entraîneur"], ["squad", "effectif"], ["injured", "blessé"], ["match", "match"], ["stadium", "stade"]],
  es: [["Breaking News", "Última hora"], ["Transfer Watch", "Mercado de fichajes"], ["victory", "victoria"], ["defeat", "derrota"], ["draw", "empate"], ["goal", "gol"], ["goals", "goles"], ["striker", "delantero"], ["midfielder", "centrocampista"], ["defender", "defensa"], ["goalkeeper", "portero"], ["manager", "entrenador"], ["squad", "plantilla"], ["injured", "lesionado"], ["match", "partido"], ["stadium", "estadio"]],
  pt: [["Breaking News", "Última hora"], ["Transfer Watch", "Mercado da bola"], ["victory", "vitória"], ["defeat", "derrota"], ["draw", "empate"], ["goal", "gol"], ["goals", "gols"], ["striker", "atacante"], ["midfielder", "meio-campista"], ["defender", "zagueiro"], ["goalkeeper", "goleiro"], ["manager", "técnico"], ["squad", "elenco"], ["injured", "lesionado"], ["match", "jogo"], ["stadium", "estádio"]],
  de: [["Breaking News", "Eilmeldung"], ["Transfer Watch", "Transfer-Radar"], ["victory", "Sieg"], ["defeat", "Niederlage"], ["draw", "Unentschieden"], ["goal", "Tor"], ["goals", "Tore"], ["striker", "Stürmer"], ["midfielder", "Mittelfeldspieler"], ["defender", "Verteidiger"], ["goalkeeper", "Torwart"], ["manager", "Trainer"], ["squad", "Kader"], ["injured", "verletzt"], ["match", "Spiel"], ["stadium", "Stadion"]],
  it: [["Breaking News", "Ultim'ora"], ["Transfer Watch", "Calciomercato"], ["victory", "vittoria"], ["defeat", "sconfitta"], ["draw", "pareggio"], ["goal", "gol"], ["goals", "gol"], ["striker", "attaccante"], ["midfielder", "centrocampista"], ["defender", "difensore"], ["goalkeeper", "portiere"], ["manager", "allenatore"], ["squad", "rosa"], ["injured", "infortunato"], ["match", "partita"], ["stadium", "stadio"]],
  nl: [["Breaking News", "Laatste nieuws"], ["Transfer Watch", "Transfernieuws"], ["victory", "zege"], ["defeat", "nederlaag"], ["draw", "gelijkspel"], ["goal", "doelpunt"], ["goals", "doelpunten"], ["striker", "spits"], ["midfielder", "middenvelder"], ["defender", "verdediger"], ["goalkeeper", "doelman"], ["manager", "trainer"], ["squad", "selectie"], ["injured", "geblesseerd"], ["match", "wedstrijd"], ["stadium", "stadion"]],
  pl: [["Breaking News", "Pilne wiadomości"], ["Transfer Watch", "Okno transferowe"], ["victory", "zwycięstwo"], ["defeat", "porażka"], ["draw", "remis"], ["goal", "gol"], ["goals", "gole"], ["striker", "napastnik"], ["midfielder", "pomocnik"], ["defender", "obrońca"], ["goalkeeper", "bramkarz"], ["manager", "trener"], ["squad", "kadra"], ["match", "mecz"], ["stadium", "stadion"]],
  ru: [["Breaking News", "Срочные новости"], ["Transfer Watch", "Трансферы"], ["victory", "победа"], ["defeat", "поражение"], ["draw", "ничья"], ["goal", "гол"], ["goals", "голы"], ["striker", "нападающий"], ["midfielder", "полузащитник"], ["defender", "защитник"], ["goalkeeper", "вратарь"], ["manager", "тренер"], ["squad", "состав"], ["match", "матч"], ["stadium", "стадион"]],
  tr: [["Breaking News", "Son Dakika"], ["Transfer Watch", "Transfer Gündemi"], ["victory", "galibiyet"], ["defeat", "mağlubiyet"], ["draw", "beraberlik"], ["goal", "gol"], ["goals", "goller"], ["striker", "forvet"], ["midfielder", "orta saha"], ["defender", "defans"], ["goalkeeper", "kaleci"], ["manager", "teknik direktör"], ["squad", "kadro"], ["match", "maç"], ["stadium", "stadyum"]],
  ar: [["Breaking News", "خبر عاجل"], ["Transfer Watch", "أخبار الانتقالات"], ["victory", "فوز"], ["defeat", "هزيمة"], ["draw", "تعادل"], ["goal", "هدف"], ["goals", "أهداف"], ["striker", "مهاجم"], ["midfielder", "لاعب وسط"], ["defender", "مدافع"], ["goalkeeper", "حارس مرمى"], ["manager", "مدرب"], ["squad", "تشكيلة"], ["match", "مباراة"], ["stadium", "ملعب"]],
  hi: [["Breaking News", "ताज़ा खबर"], ["Transfer Watch", "ट्रांसफर वॉच"], ["victory", "जीत"], ["defeat", "हार"], ["draw", "ड्रॉ"], ["goal", "गोल"], ["goals", "गोल"], ["striker", "स्ट्राइकर"], ["midfielder", "मिडफ़ील्डर"], ["defender", "डिफ़ेंडर"], ["goalkeeper", "गोलकीपर"], ["manager", "कोच"], ["squad", "टीम"], ["match", "मैच"], ["stadium", "स्टेडियम"]],
  bn: [["Breaking News", "ব্রেকিং নিউজ"], ["Transfer Watch", "দলবদল"], ["victory", "জয়"], ["defeat", "পরাজয়"], ["draw", "ড্র"], ["goal", "গোল"], ["goals", "গোল"], ["striker", "স্ট্রাইকার"], ["midfielder", "মিডফিল্ডার"], ["defender", "ডিফেন্ডার"], ["goalkeeper", "গোলরক্ষক"], ["manager", "কোচ"], ["squad", "স্কোয়াড"], ["match", "ম্যাচ"], ["stadium", "স্টেডিয়াম"]],
  ur: [["Breaking News", "بریکنگ نیوز"], ["Transfer Watch", "ٹرانسفرز"], ["victory", "فتح"], ["defeat", "شکست"], ["draw", "ڈرا"], ["goal", "گول"], ["goals", "گولز"], ["striker", "اسٹرائیکر"], ["midfielder", "مڈفیلڈر"], ["defender", "ڈیفنڈر"], ["goalkeeper", "گول کیپر"], ["manager", "کوچ"], ["squad", "اسکواڈ"], ["match", "میچ"], ["stadium", "اسٹیڈیم"]],
  id: [["Breaking News", "Berita Terkini"], ["Transfer Watch", "Pantauan Transfer"], ["victory", "kemenangan"], ["defeat", "kekalahan"], ["draw", "seri"], ["goal", "gol"], ["goals", "gol"], ["striker", "penyerang"], ["midfielder", "gelandang"], ["defender", "bek"], ["goalkeeper", "kiper"], ["manager", "pelatih"], ["squad", "skuad"], ["match", "pertandingan"], ["stadium", "stadion"]],
  ms: [["Breaking News", "Berita Terkini"], ["Transfer Watch", "Berita Perpindahan"], ["victory", "kemenangan"], ["defeat", "kekalahan"], ["draw", "seri"], ["goal", "gol"], ["goals", "gol"], ["striker", "penyerang"], ["midfielder", "pemain tengah"], ["defender", "pertahanan"], ["goalkeeper", "penjaga gol"], ["manager", "jurulatih"], ["squad", "skuad"], ["match", "perlawanan"], ["stadium", "stadium"]],
  vi: [["Breaking News", "Tin nóng"], ["Transfer Watch", "Tin chuyển nhượng"], ["victory", "chiến thắng"], ["defeat", "thất bại"], ["draw", "hòa"], ["goal", "bàn thắng"], ["goals", "bàn thắng"], ["striker", "tiền đạo"], ["midfielder", "tiền vệ"], ["defender", "hậu vệ"], ["goalkeeper", "thủ môn"], ["manager", "huấn luyện viên"], ["squad", "đội hình"], ["match", "trận đấu"], ["stadium", "sân vận động"]],
  th: [["Breaking News", "ข่าวด่วน"], ["Transfer Watch", "ตลาดซื้อขาย"], ["victory", "ชัยชนะ"], ["defeat", "พ่ายแพ้"], ["draw", "เสมอ"], ["goal", "ประตู"], ["goals", "ประตู"], ["striker", "กองหน้า"], ["midfielder", "กองกลาง"], ["defender", "กองหลัง"], ["goalkeeper", "ผู้รักษาประตู"], ["manager", "ผู้จัดการทีม"], ["squad", "ขุมกำลัง"], ["match", "การแข่งขัน"], ["stadium", "สนามกีฬา"]],
  ja: [["Breaking News", "速報"], ["Transfer Watch", "移籍情報"], ["victory", "勝利"], ["defeat", "敗戦"], ["draw", "引き分け"], ["goal", "ゴール"], ["goals", "ゴール"], ["striker", "フォワード"], ["midfielder", "ミッドフィールダー"], ["defender", "ディフェンダー"], ["goalkeeper", "ゴールキーパー"], ["manager", "監督"], ["squad", "スカッド"], ["match", "試合"], ["stadium", "スタジアム"]],
  ko: [["Breaking News", "속보"], ["Transfer Watch", "이적 소식"], ["victory", "승리"], ["defeat", "패배"], ["draw", "무승부"], ["goal", "골"], ["goals", "골"], ["striker", "공격수"], ["midfielder", "미드필더"], ["defender", "수비수"], ["goalkeeper", "골키퍼"], ["manager", "감독"], ["squad", "스쿼드"], ["match", "경기"], ["stadium", "경기장"]],
  "zh-CN": [["Breaking News", "突发新闻"], ["Transfer Watch", "转会观察"], ["victory", "胜利"], ["defeat", "失利"], ["draw", "平局"], ["goal", "进球"], ["goals", "进球"], ["striker", "前锋"], ["midfielder", "中场"], ["defender", "后卫"], ["goalkeeper", "门将"], ["manager", "主帅"], ["squad", "阵容"], ["match", "比赛"], ["stadium", "球场"]],
  "zh-TW": [["Breaking News", "突發新聞"], ["Transfer Watch", "轉會觀察"], ["victory", "勝利"], ["defeat", "失利"], ["draw", "平手"], ["goal", "進球"], ["goals", "進球"], ["striker", "前鋒"], ["midfielder", "中場"], ["defender", "後衛"], ["goalkeeper", "門將"], ["manager", "主帥"], ["squad", "陣容"], ["match", "比賽"], ["stadium", "球場"]],
};

const EXACT_MAP = new Map();
for (const [en, map] of Object.entries(PHRASE_TABLE)) {
  EXACT_MAP.set(en.trim(), map);
}
for (const [en, map] of Object.entries(NEWS_TABLE)) {
  EXACT_MAP.set(en.trim(), map);
}

const CACHE_LS_KEY = "mfn_tr_cache_v1";
let memoryCache = null;

function getCacheStore() {
  if (memoryCache) return memoryCache;
  memoryCache = {};
  if (typeof window !== "undefined") {
    try {
      const raw = window.localStorage.getItem(CACHE_LS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
          memoryCache = parsed;
        }
      }
    } catch {
      memoryCache = {};
    }
  }
  return memoryCache;
}

export function getCachedTranslation(langCode, rawText) {
  if (!langCode || langCode === "en" || !rawText) return null;
  const store = getCacheStore();
  return store[`${langCode}::${rawText}`] || null;
}

export function setCachedTranslation(langCode, rawText, translated) {
  if (!langCode || langCode === "en" || !rawText || !translated) return;
  const store = getCacheStore();
  store[`${langCode}::${rawText}`] = translated;
  if (typeof window !== "undefined") {
    try {
      const keys = Object.keys(store);
      if (keys.length > 1800) {
        for (let i = 0; i < 350; i++) {
          delete store[keys[i]];
        }
      }
      window.localStorage.setItem(CACHE_LS_KEY, JSON.stringify(store));
    } catch {
      // ignore storage quota
    }
  }
}

export function isExactDictionaryHit(rawText, langCode) {
  if (!langCode || langCode === "en") return true;
  const trimmed = String(rawText || "").trim();
  if (!trimmed) return true;
  const exactMap = EXACT_MAP.get(trimmed);
  if (exactMap && exactMap[langCode]) return true;
  if (getCachedTranslation(langCode, trimmed)) return true;
  for (const rule of PATTERN_RULES) {
    if (rule.re.test(trimmed)) return true;
  }
  return false;
}

export function translateTextInstant(rawText, langCode) {
  if (!langCode || langCode === "en") return rawText;
  const text = String(rawText || "");
  const trimmed = text.trim();
  if (!trimmed) return text;

  // 1. Cached remote/curated translation first
  const cached = getCachedTranslation(langCode, trimmed);
  if (cached) {
    return text.replace(trimmed, cached);
  }

  // 2. Exact dictionary match
  const exactMap = EXACT_MAP.get(trimmed);
  if (exactMap && exactMap[langCode]) {
    return text.replace(trimmed, exactMap[langCode]);
  }

  // 3. Pattern rules
  for (const rule of PATTERN_RULES) {
    const match = trimmed.match(rule.re);
    if (match) {
      const result = rule.fn(match, langCode);
      if (result) return text.replace(trimmed, result);
    }
  }

  // 4. Word/phrase glossary fallback
  const glossary = GLOSSARY[langCode];
  if (glossary && trimmed.length >= 3) {
    let out = trimmed;
    let changed = false;
    for (const [src, dst] of glossary) {
      const re = new RegExp(`\\b${src.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "gi");
      if (re.test(out)) {
        out = out.replace(re, dst);
        changed = true;
      }
    }
    if (changed) {
      return text.replace(trimmed, out);
    }
  }

  return text;
}
