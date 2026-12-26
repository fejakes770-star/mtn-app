const ASSET_V = "?v=3";

const RAW_FOLLOW_LEAGUES = [
  { id: "EPL", label: "EPL", icon: "/assets/leagues/epl.png", cols: 4 },
  { id: "La Liga", label: "La Liga", icon: "/assets/leagues/laliga.png", cols: 4 },
  { id: "Serie A", label: "Serie A", icon: "/assets/leagues/seriea.png", cols: 4 },
  { id: "Bundesliga", label: "Bundesliga", icon: "/assets/leagues/bundesliga.png", cols: 4 },
  { id: "Ligue 1", label: "Ligue 1", icon: "/assets/leagues/ligue1.png", cols: 4 },
  { id: "Saudi Pro League", label: "Saudi Pro League", icon: "/assets/leagues/spl.png", cols: 4 },
  { id: "Cups", label: "Cups", icon: "/assets/leagues/cups.png", cols: 4 },
];

export const FOLLOW_LEAGUES = RAW_FOLLOW_LEAGUES.map((l) => ({
  ...l,
  icon: `${l.icon}${ASSET_V}`,
}));

const RAW_FOLLOW_CLUBS_BY_LEAGUE = {
  EPL: [
    { id: "epl-man-utd", name: "Man Utd", logo: "/assets/clubs/man-utd.png" },
    { id: "epl-man-city", name: "Man City", logo: "/assets/clubs/man-city.png" },
    { id: "epl-liverpool", name: "Liverpool", logo: "/assets/clubs/liverpool.png" },
    { id: "epl-arsenal", name: "Arsenal", logo: "/assets/clubs/arsenal.png" },
    { id: "epl-chelsea", name: "Chelsea", logo: "/assets/clubs/chelsea.png" },
    { id: "epl-tottenham", name: "Tottenham", logo: "/assets/clubs/tottenham.png" },
    { id: "epl-newcastle", name: "Newcastle", logo: "/assets/clubs/newcastle.png" },
    { id: "epl-aston-villa", name: "Aston Villa", logo: "/assets/clubs/aston-villa.png" },
    { id: "epl-west-ham", name: "West Ham", logo: "/assets/clubs/west-ham.png" },
    { id: "epl-brighton", name: "Brighton", logo: "/assets/clubs/brighton.png" },
    { id: "epl-fulham", name: "Fulham", logo: "/assets/clubs/fulham.png" },
    { id: "epl-everton", name: "Everton", logo: "/assets/clubs/everton.png" },
    { id: "epl-leicester", name: "Leicester", logo: "/assets/clubs/leicester.png" },
    { id: "epl-nottm-forest", name: "Nottm Forest", logo: "/assets/clubs/nottm-forest.png" },
    { id: "epl-brentford", name: "Brentford", logo: "/assets/clubs/brentford.png" },
    { id: "epl-bournemouth", name: "Bournemouth", logo: "/assets/clubs/bournemouth.png" },
    { id: "epl-crystal-palace", name: "Crystal Palace", logo: "/assets/clubs/crystal-palace.png" },
    { id: "epl-southampton", name: "Southampton", logo: "/assets/clubs/southampton.png" },
    { id: "epl-wolves", name: "Wolves", logo: "/assets/clubs/wolves.png" },
    { id: "epl-ipswich-town", name: "Ipswich Town", logo: "/assets/clubs/ipswich-town.png" },
  ],
  "La Liga": [
    { id: "laliga-athletic-club", name: "Athletic Club", logo: "/assets/clubs/athletic-club.png" },
    { id: "laliga-atletico-madrid", name: "Atlético Madrid", logo: "/assets/clubs/atletico-madrid.png" },
    { id: "laliga-ca-osasuna", name: "CA Osasuna", logo: "/assets/clubs/ca-osasuna.png" },
    { id: "laliga-celta-vigo", name: "Celta Vigo", logo: "/assets/clubs/celta-vigo.png" },
    { id: "laliga-deportivo-alaves", name: "Deportivo Alavés", logo: "/assets/clubs/deportivo-alaves.png" },
    { id: "laliga-elche-cf", name: "Elche CF", logo: "/assets/clubs/elche-cf.png" },
    { id: "laliga-fc-barcelona", name: "FC Barcelona", logo: "/assets/clubs/fc-barcelona.png" },
    { id: "laliga-getafe-cf", name: "Getafe CF", logo: "/assets/clubs/getafe-cf.png" },
    { id: "laliga-levante-ud", name: "Levante UD", logo: "/assets/clubs/levante-ud.png" },
    { id: "laliga-malaga-cf", name: "Málaga CF", logo: "/assets/clubs/malaga-cf.png" },
    { id: "laliga-racing-santander", name: "Racing Santander", logo: "/assets/clubs/racing-santander.png" },
    { id: "laliga-rayo-vallecano", name: "Rayo Vallecano", logo: "/assets/clubs/rayo-vallecano.png" },
    { id: "laliga-deportivo-la-coruna", name: "Deportivo La Coruña", logo: "/assets/clubs/deportivo-la-coruna.png" },
    { id: "laliga-rcd-espanyol", name: "RCD Espanyol", logo: "/assets/clubs/rcd-espanyol.png" },
    { id: "laliga-real-betis", name: "Real Betis", logo: "/assets/clubs/real-betis.png" },
    { id: "laliga-real-madrid", name: "Real Madrid", logo: "/assets/clubs/real-madrid.png" },
    { id: "laliga-real-sociedad", name: "Real Sociedad", logo: "/assets/clubs/real-sociedad.png" },
    { id: "laliga-sevilla-fc", name: "Sevilla FC", logo: "/assets/clubs/sevilla-fc.png" },
    { id: "laliga-valencia-cf", name: "Valencia CF", logo: "/assets/clubs/valencia-cf.png" },
    { id: "laliga-villarreal-cf", name: "Villarreal CF", logo: "/assets/clubs/villarreal-cf.png" },
  ],
  "Serie A": [
    { id: "seriea-atalanta", name: "Atalanta", logo: "/assets/clubs/atalanta.png" },
    { id: "seriea-bologna", name: "Bologna", logo: "/assets/clubs/bologna.png" },
    { id: "seriea-cagliari", name: "Cagliari", logo: "/assets/clubs/cagliari.png" },
    { id: "seriea-como", name: "Como", logo: "/assets/clubs/como.png" },
    { id: "seriea-fiorentina", name: "Fiorentina", logo: "/assets/clubs/fiorentina.png" },
    { id: "seriea-genoa", name: "Genoa", logo: "/assets/clubs/genoa.png" },
    { id: "seriea-inter-milan", name: "Inter Milan", logo: "/assets/clubs/inter-milan.png" },
    { id: "seriea-juventus", name: "Juventus", logo: "/assets/clubs/juventus.png" },
    { id: "seriea-lazio", name: "Lazio", logo: "/assets/clubs/lazio.png" },
    { id: "seriea-lecce", name: "Lecce", logo: "/assets/clubs/lecce.png" },
    { id: "seriea-ac-milan", name: "AC Milan", logo: "/assets/clubs/ac-milan.png" },
    { id: "seriea-monza", name: "Monza", logo: "/assets/clubs/monza.png" },
    { id: "seriea-napoli", name: "Napoli", logo: "/assets/clubs/napoli.png" },
    { id: "seriea-parma", name: "Parma", logo: "/assets/clubs/parma.png" },
    { id: "seriea-pisa", name: "Pisa", logo: "/assets/clubs/pisa.png" },
    { id: "seriea-roma", name: "Roma", logo: "/assets/clubs/roma.png" },
    { id: "seriea-sassuolo", name: "Sassuolo", logo: "/assets/clubs/sassuolo.png" },
    { id: "seriea-torino", name: "Torino", logo: "/assets/clubs/torino.png" },
    { id: "seriea-udinese", name: "Udinese", logo: "/assets/clubs/udinese.png" },
    { id: "seriea-venezia", name: "Venezia", logo: "/assets/clubs/venezia.png" },
  ],
  Bundesliga: [
    { id: "bl-bayern-munich", name: "Bayern Munich", logo: "/assets/clubs/bayern-munich.png" },
    { id: "bl-borussia-dortmund", name: "Borussia Dortmund", logo: "/assets/clubs/borussia-dortmund.png" },
    { id: "bl-rb-leipzig", name: "RB Leipzig", logo: "/assets/clubs/rb-leipzig.png" },
    { id: "bl-bayer-leverkusen", name: "Bayer Leverkusen", logo: "/assets/clubs/bayer-leverkusen.png" },
    { id: "bl-eintracht-frankfurt", name: "Eintracht Frankfurt", logo: "/assets/clubs/eintracht-frankfurt.png" },
    { id: "bl-borussia-monchengladbach", name: "Borussia Mönchengladbach", logo: "/assets/clubs/borussia-monchengladbach.png" },
    { id: "bl-vfb-stuttgart", name: "VfB Stuttgart", logo: "/assets/clubs/vfb-stuttgart.png" },
    { id: "bl-sc-freiburg", name: "SC Freiburg", logo: "/assets/clubs/sc-freiburg.png" },
    { id: "bl-tsg-hoffenheim", name: "TSG Hoffenheim", logo: "/assets/clubs/tsg-hoffenheim.png" },
    { id: "bl-fc-heidenheim", name: "1. FC Heidenheim", logo: "/assets/clubs/fc-heidenheim.png" },
    { id: "bl-fc-union-berlin", name: "1. FC Union Berlin", logo: "/assets/clubs/fc-union-berlin.png" },
    { id: "bl-werder-bremen", name: "Werder Bremen", logo: "/assets/clubs/werder-bremen.png" },
    { id: "bl-fc-koln", name: "1. FC Köln", logo: "/assets/clubs/fc-koln.png" },
    { id: "bl-fsv-mainz-05", name: "FSV Mainz 05", logo: "/assets/clubs/fsv-mainz-05.png" },
    { id: "bl-fc-augsburg", name: "FC Augsburg", logo: "/assets/clubs/fc-augsburg.png" },
    { id: "bl-vfl-wolfsburg", name: "VfL Wolfsburg", logo: "/assets/clubs/vfl-wolfsburg.png" },
    { id: "bl-sv-darmstadt-98", name: "SV Darmstadt 98", logo: "/assets/clubs/sv-darmstadt-98.png" },
    { id: "bl-fc-st-pauli", name: "FC St. Pauli", logo: "/assets/clubs/fc-st-pauli.png" },
  ],
  "Ligue 1": [
    { id: "l1-psg", name: "Paris Saint-Germain", logo: "/assets/clubs/psg.png" },
    { id: "l1-marseille", name: "Marseille", logo: "/assets/clubs/marseille.png" },
    { id: "l1-monaco", name: "Monaco", logo: "/assets/clubs/monaco.png" },
    { id: "l1-lyon", name: "Lyon", logo: "/assets/clubs/lyon.png" },
    { id: "l1-lille", name: "Lille", logo: "/assets/clubs/lille.png" },
    { id: "l1-nice", name: "Nice", logo: "/assets/clubs/nice.png" },
    { id: "l1-rennes", name: "Rennes", logo: "/assets/clubs/rennes.png" },
    { id: "l1-lens", name: "Lens", logo: "/assets/clubs/lens.png" },
    { id: "l1-angers", name: "Angers", logo: "/assets/clubs/angers.png" },
    { id: "l1-toulouse", name: "Toulouse", logo: "/assets/clubs/toulouse.png" },
    { id: "l1-brest", name: "Brest", logo: "/assets/clubs/brest.png" },
    { id: "l1-montpellier", name: "Montpellier", logo: "/assets/clubs/montpellier.png" },
    { id: "l1-strasbourg", name: "Strasbourg", logo: "/assets/clubs/strasbourg.png" },
    { id: "l1-metz", name: "Metz", logo: "/assets/clubs/metz.png" },
    { id: "l1-le-havre", name: "Le Havre", logo: "/assets/clubs/le-havre.png" },
  ],
  "Saudi Pro League": [
    { id: "spl-al-nassr", name: "Al Nassr", logo: "/assets/clubs/al-nassr.png" },
    { id: "spl-al-hilal", name: "Al Hilal", logo: "/assets/clubs/al-hilal.png" },
    { id: "spl-al-ittihad", name: "Al Ittihad", logo: "/assets/clubs/al-ittihad.png" },
    { id: "spl-al-ahli", name: "Al Ahli", logo: "/assets/clubs/al-ahli-saudi.png" },
    { id: "spl-al-qadsiah", name: "Al Qadsiah", logo: "/assets/clubs/al-qadsiah.png" },
    { id: "spl-al-shabab", name: "Al Shabab", logo: "/assets/clubs/al-shabab.png" },
    { id: "spl-al-ettifaq", name: "Al-Ettifaq", logo: "/assets/clubs/al-ettifaq.png" },
    { id: "spl-neom-sc", name: "Neom SC", logo: "/assets/clubs/neom-sc.png" },
    { id: "spl-al-diriyah", name: "Al Diriyah", logo: "/assets/clubs/al-diriyah.png" },
    { id: "spl-al-khaleej", name: "Al Khaleej", logo: "/assets/clubs/al-khaleej.png" },
    { id: "spl-al-kholood", name: "Al Kholood", logo: "/assets/clubs/al-kholood.png" },
    { id: "spl-al-riyadh", name: "Al Riyadh", logo: "/assets/clubs/al-riyadh.png" },
    { id: "spl-al-fayha", name: "Al-Fayha", logo: "/assets/clubs/al-fayha.png" },
    { id: "spl-al-hazem", name: "Al Hazem", logo: "/assets/clubs/al-hazem.png" },
    { id: "spl-al-faisaly", name: "Al-Faisaly", logo: "/assets/clubs/al-faisaly.png" },
    { id: "spl-al-fateh", name: "Al Fateh", logo: "/assets/clubs/al-fateh.png" },
    { id: "spl-al-taawoun", name: "Al-Taawoun", logo: "/assets/clubs/al-taawoun.png" },
    { id: "spl-abha", name: "Abha", logo: "/assets/clubs/abha.png" },
  ],
  Cups: [
    { id: "cup-fa-cup", name: "FA Cup", logo: "/assets/cups/fa-cup.png" },
    { id: "cup-champions-league", name: "Champions League", logo: "/assets/cups/champions-league.png" },
    { id: "cup-europa-league", name: "Europa League", logo: "/assets/cups/europa-league.png" },
    { id: "cup-conference-league", name: "Conference League", logo: "/assets/cups/conference-league.png" },
    { id: "cup-carabao-cup", name: "Carabao Cup", logo: "/assets/cups/carabao-cup.png" },
    { id: "cup-community-shield", name: "Community Shield", logo: "/assets/cups/community-shield.png" },
    { id: "cup-uefa-super-cup", name: "UEFA Super Cup", logo: "/assets/cups/uefa-super-cup.png" },
    { id: "cup-copa-del-rey", name: "Copa del Rey", logo: "/assets/cups/copa-del-rey.png" },
    { id: "cup-coppa-italia", name: "Coppa Italia", logo: "/assets/cups/coppa-italia.png" },
    { id: "cup-dfb-pokal", name: "DFB-Pokal", logo: "/assets/cups/dfb-pokal.png" },
    { id: "cup-coupe-de-france", name: "Coupe de France", logo: "/assets/cups/coupe-de-france.png" },
    { id: "cup-world-cup", name: "FIFA World Cup", logo: "/assets/cups/world-cup.png" },
    { id: "cup-uefa-euro", name: "UEFA Euro", logo: "/assets/cups/uefa-euro.png" },
    { id: "cup-nations-league", name: "Nations League", logo: "/assets/cups/nations-league.png" },
    { id: "cup-afcon", name: "AFCON", logo: "/assets/cups/afcon.png" },
    { id: "cup-copa-america", name: "Copa América", logo: "/assets/cups/copa-america.png" },
    { id: "cup-club-world-cup", name: "Club World Cup", logo: "/assets/cups/club-world-cup.png" },
    { id: "cup-copa-libertadores", name: "Copa Libertadores", logo: "/assets/cups/copa-libertadores.png" },
    { id: "cup-afc-champions-league", name: "AFC Champions", logo: "/assets/cups/afc-champions-league.png" },
  ],
};

export const FOLLOW_CLUBS_BY_LEAGUE = Object.fromEntries(
  Object.entries(RAW_FOLLOW_CLUBS_BY_LEAGUE).map(([league, clubs]) => [
    league,
    clubs.map((club) => ({ ...club, logo: `${club.logo}${ASSET_V}` })),
  ])
);

export const ALL_FOLLOW_CLUBS = Object.entries(FOLLOW_CLUBS_BY_LEAGUE).flatMap(
  ([league, clubs]) => clubs.map((club) => ({ ...club, league }))
);

let preloadedImages = null;

export function preloadFollowClubAssets() {
  if (typeof window === "undefined" || preloadedImages) return;
  const urls = [
    ...FOLLOW_LEAGUES.map((l) => l.icon),
    ...ALL_FOLLOW_CLUBS.map((c) => c.logo),
  ];
  preloadedImages = urls.map((src) => {
    const img = new window.Image();
    img.decoding = "async";
    img.src = src;
    if (typeof img.decode === "function") {
      img.decode().catch(() => {});
    }
    return img;
  });
}
