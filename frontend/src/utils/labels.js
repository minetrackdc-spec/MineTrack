// Codes enregistrés par le serveur -> texte affiché.
const LABELS = {
  low: 'Faible', medium: 'Moyen', high: 'Élevé', critical: 'Critique',
  near_miss: 'Presque-accident', accident: 'Accident', violation: 'Violation', environmental: 'Environnement',
  observation: 'Observation', field_report: 'Signalé sur le terrain',
  active: 'Actif', completed: 'Terminé', pending: 'En attente',
  operational: 'Opérationnel', maintenance: 'Maintenance', breakdown: 'En panne', standby: 'En attente',
  fuel: 'Carburant', labor: "Main-d'œuvre", explosives: 'Explosifs', equipment: 'Équipements', redevance: 'Redevances', other: 'Autre',
};

export const labelOf = (code) => LABELS[code] || code;
