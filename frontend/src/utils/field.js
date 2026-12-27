// Petits outils communs aux écrans de saisie.

/** Date du téléphone AAAA-MM-JJ (toISOString donne la date UTC : fausse de minuit à 2 h en RDC). */
export const isoDay = (date = new Date()) => date.toLocaleDateString('sv-SE');

export const currentShift = (date = new Date()) => (date.getHours() >= 6 && date.getHours() < 18 ? 'day' : 'night');

export const asList = (data) => (Array.isArray(data) ? data : data?.items || []);

const isFaceSafe = (exam) => exam.ground_condition === 'safe' && Number(exam.ventilation_ok) !== 0;

/** Dernière inspection de chaque PEG (la plus récente gagne), avec son verdict `safe`. */
export function latestExams(exams) {
  const byPeg = new Map();
  [...exams]
    .sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''))
    .forEach((exam) => {
      const key = (exam.peg_id || '').trim().toUpperCase();
      if (!byPeg.has(key)) byPeg.set(key, { ...exam, safe: isFaceSafe(exam) });
    });
  return byPeg;
}

// Limites courantes en mine souterraine — À FAIRE CONFIRMER par le responsable HSE du site.
const GAS_LIMITS = [
  ['gas_o2', 'O2', '%', (v) => v < 19.5 || v > 23.5, 'normal : 19,5 à 23,5 %'],
  ['gas_co', 'CO', 'ppm', (v) => v > 25, 'maximum : 25 ppm'],
  ['gas_ch4', 'CH4', '%', (v) => v >= 1, 'doit rester sous 1 %'],
];

/** Relevés gaz hors limites, en toutes lettres (liste vide si tout est normal ou non mesuré). */
export const gasAlerts = (readings) => GAS_LIMITS
  .filter(([key, , , isOut]) => readings[key] !== '' && readings[key] != null && isOut(Number(readings[key])))
  .map(([key, name, unit, , limit]) => `${name} ${readings[key]} ${unit} (${limit})`);

// Teneurs d'un échantillon (module « geology » de l'API).
const UNITS = { grade_au_gt: ['Au', 'g/t'], grade_cu_pct: ['Cu', '%'], grade_co_pct: ['Co', '%'], grade_coltan_gt: ['Coltan', 'g/t'] };

export const gradeText = (sample) => Object.entries(UNITS)
  .filter(([key]) => sample[key] != null)
  .map(([key, [name, unit]]) => `${name} ${sample[key]} ${unit}`)
  .join(' · ');
