// Mesure d'audience des sites MELEC — point de réception commun (fonction Cloudflare Pages).
// Le navigateur envoie « site|page|visite|appareil » (audience.js de chaque site). Cloudflare indique ici,
// pour la requête en cours, le pays, la région, la ville et le code postal estimés du fournisseur d'accès :
// on n'en garde que le pays, la région, le département et la ville, puis on transmet le tout à la base.
// L'adresse IP n'est ni lue ni transmise ; aucun cookie ; réponse vide.

const BASE = 'https://bcvhuziwdwaorkxqsrch.supabase.co/rest/v1/rpc/audience_compter';
const CLE = 'sb_publishable_B95li1RB6XAlzRY7KvmyiA_kgpD1FcW';
const SITES = {
  atelier: ['https://latelier.melec-addict.fr'],
  'melec-addict': ['https://www.melec-addict.fr', 'https://melec-addict.fr'],
  'habil-melec': ['https://www.habil-melec.fr', 'https://habil-melec.fr'],
  carnet: ['https://carnet.habil-melec.fr'],
};
const ROBOTS = /bot|crawl|spider|slurp|preview|monitor|headless|lighthouse|pingdom|uptime|curl|wget|python|scrapy|httpclient|facebookexternalhit|gptbot|claude|anthropic|perplexity|bytespider|ccbot/i;

// Régions françaises (découpage 2016) par département.
const REGIONS_FR = {
  'Auvergne-Rhône-Alpes': '01 03 07 15 26 38 42 43 63 69 73 74',
  'Bourgogne-Franche-Comté': '21 25 39 58 70 71 89 90',
  Bretagne: '22 29 35 56',
  'Centre-Val de Loire': '18 28 36 37 41 45',
  Corse: '2A 2B',
  'Grand Est': '08 10 51 52 54 55 57 67 68 88',
  'Hauts-de-France': '02 59 60 62 80',
  'Île-de-France': '75 77 78 91 92 93 94 95',
  Normandie: '14 27 50 61 76',
  'Nouvelle-Aquitaine': '16 17 19 23 24 33 40 47 64 79 86 87',
  Occitanie: '09 11 12 30 31 32 34 46 48 65 66 81 82',
  'Pays de la Loire': '44 49 53 72 85',
  "Provence-Alpes-Côte d'Azur": '04 05 06 13 83 84',
};
const REGION_DU_DEP = Object.fromEntries(Object.entries(REGIONS_FR).flatMap(([r, d]) => d.split(' ').map(n => [n, r])));
const OUTRE_MER = { GP: ['Guadeloupe', '971'], MQ: ['Martinique', '972'], GF: ['Guyane', '973'], RE: ['La Réunion', '974'], YT: ['Mayotte', '976'] };
const PROVINCES = { CA: { QC: 'Québec', ON: 'Ontario', BC: 'Colombie-Britannique', AB: 'Alberta', MB: 'Manitoba', SK: 'Saskatchewan', NS: 'Nouvelle-Écosse', NB: 'Nouveau-Brunswick', NL: 'Terre-Neuve-et-Labrador', PE: 'Île-du-Prince-Édouard', YT: 'Yukon', NT: 'Territoires du Nord-Ouest', NU: 'Nunavut' },
  BE: { BRU: 'Bruxelles-Capitale', WAL: 'Wallonie', VLG: 'Flandre' } };

/** Département déduit du code postal estimé (approximatif : une commune peut dépendre d'un bureau voisin). */
export function departement(codePostal) {
  const cp = String(codePostal || '').trim();
  if (!/^\d{5}$/.test(cp)) return '';
  if (cp.startsWith('20')) return Number(cp.slice(0, 3)) < 202 ? '2A' : '2B';
  if (cp.startsWith('97')) return /^97[1-46]/.test(cp) ? cp.slice(0, 3) : '';
  if (cp.startsWith('98') || cp === '00000') return '';
  return cp.slice(0, 2);
}

const propre = texte => String(texte || '').replace(/\|/g, ' ').trim().slice(0, 60);

/** Pays, région, département et ville d'après les informations Cloudflare de la requête (`request.cf`). */
export function lieu(cf = {}) {
  const pays = /^[A-Z]{2}$/.test(cf.country || '') && !['XX', 'T1'].includes(cf.country) ? cf.country : '';
  if (!pays) return ['', '', '', ''];
  const ville = propre(cf.city);
  if (OUTRE_MER[pays]) return [pays, ...OUTRE_MER[pays], ville];
  if (pays === 'FR') {
    const dep = departement(cf.postalCode);
    return REGION_DU_DEP[dep] ? [pays, REGION_DU_DEP[dep], dep, ville] : [pays, '', '', ville];
  }
  return [pays, propre(PROVINCES[pays]?.[cf.regionCode] || cf.region), '', ville];
}

/** Appareil d'après le navigateur, si la page ne l'a pas indiqué. */
export function appareil(navigateur) {
  if (/ipad|tablet|kindle|silk|playbook|android(?!.*mobile)/i.test(navigateur)) return 'tablette';
  if (/mobi|iphone|ipod|android|windows phone|blackberry|opera mini/i.test(navigateur)) return 'telephone';
  return 'ordinateur';
}

/** Corps transmis à la base, ou null si l'envoi doit être ignoré. */
export function corpsPourLaBase(texte, origine, navigateur, cf) {
  if (typeof texte !== 'string' || texte.length > 300 || ROBOTS.test(navigateur || '') || !navigateur) return null;
  const [site, page, visite, app] = texte.split('|');
  if (!SITES[site]?.includes(origine) || !page?.startsWith('/')) return null;
  const typeAppareil = ['telephone', 'tablette', 'ordinateur'].includes(app) ? app : appareil(navigateur);
  return [site, page.slice(0, 200), visite === '1' ? '1' : '0', typeAppareil, ...lieu(cf)].join('|');
}

const vide = origine => new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store', ...(origine ? { 'Access-Control-Allow-Origin': origine, Vary: 'Origin' } : {}) } });

export async function onRequestPost({ request, waitUntil }) {
  const origine = request.headers.get('origin') || '';
  try {
    const corps = corpsPourLaBase(await request.text(), origine, request.headers.get('user-agent') || '', request.cf);
    if (corps) {
      const envoi = fetch(`${BASE}?apikey=${CLE}`, { method: 'POST', body: corps, headers: { 'Content-Type': 'text/plain' } }).catch(() => undefined);
      if (waitUntil) waitUntil(envoi); else await envoi;
    }
  } catch { /* la mesure ne doit jamais gêner le site */ }
  return vide(Object.values(SITES).flat().includes(origine) ? origine : '');
}

export const onRequestOptions = ({ request }) => vide(Object.values(SITES).flat().includes(request.headers.get('origin')) ? request.headers.get('origin') : '');
