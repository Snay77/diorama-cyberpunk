// Modifie les valeurs ici puis recharge la page. Tous les temps sont en secondes.
// Les paires [minimum, maximum] donnent un délai aléatoire. [5, 5] donne toujours 5 s.
// Garde les durées et vitesses positives. Les délais peuvent être à zéro.

// Volumes de 0 (silence) à 1 (maximum).
export const volumes = {
  musiqueNuit: 0.32,       // The Streets
  musiqueAllumee: 0.32,    // Hyper
  pluie: 0.30,
  tonnerreLointain: 0.2,
  paratonnerre: 0.4,
  neonMin: 0.08,           // Selon la luminosité des lettres de BAR
  neonMax: 0.23,
  glitchAmbiance: 0.8,
  glitchEclair: 0.8,
  glitchAllumage: 0.8,
  glitchPolice: 0.8,
  glitchCombat: 0.8,
}

export const audio = {
  debutHyper: 20,          // Position de départ dans le morceau
  fonduMusique: 0.85,
  attenteLectureAuto: 1.8, // Avant de proposer le choix avec ou sans son
}

export const fourgon = {
  premierDepart: 2,        // Après la fin de l’allumage
  stationnaire: 5,         // Après chaque retour, avant la prochaine scène
  decollage: 0.85,
  trajet: 2.45,            // Durée d’un aller, puis d’un retour
  horsChamp: 0.7,          // Pause minimale si aucune scène n’est en cours
}

// Vitesse de chaque scène complète. 1 = normale, 0.5 = ralenti, 2 = deux fois plus vite.
export const vitesse = { police: 1, motos: 1, combat: 1 }

// Repères depuis le départ du fourgon, à vitesse normale.
export const police = {
  arrivee: 1.02, arret: 3.75, depart: 7.85, sortie: 11.25,
  fermetureBar: 3.82, reouvertureBar: 8.65,
}

export const motos = {
  ouvertureGarage: 0.92,
  dureeOuverture: 1,
  premiereMoto: 2.08,
  entreMotos: 0.76,
  fermetureApresDerniere: 1.25,
  dureeFermeture: 0.75,
  pauseFinale: 0.25,
}

export const lumieres = {
  entreGroupes: 0.145,     // Allumage progressif des néons
  fondu: 0.52,
  entreProjecteurs: 0.41,
  parCouleur: 1.8,         // Fenêtre et tour du toit
  porteBar: 1 / 1.8,       // Durée d’ouverture ou de fermeture
  premierClignotement: 0.82, // Durée du premier flash de BAR
  entreSeries: [0.65, 2.4],
  entreClignotements: [0.16, 0.38],
  flashCourt: [0.18, 0.34],
  flashFinal: [0.32, 0.96],
}

export const orage = {
  premierEclair: 9,
  entreEclairs: [14, 32],  // Pause après la fin du flash
  dureeEclair: 1.1,
  descenteFoudre: 0.18,    // Du clic à l’impact sur le paratonnerre
  tonnerreLointain: 0.54,  // Retard du son après le flash
  tonnerreParatonnerre: 0,
}

export const glitchs = {
  premier: 4,              // Temps passé dans le noir
  entreGlitchs: [15, 30],
  apresEclair: 2.5,
  apresAllumage: 1.6,
  pauseAmbiance: 4,        // Évite deux glitchs trop rapprochés après un éclair
  dureeAmbiance: 0.18,
  dureeEclair: 0.18,
  dureeAllumage: 0.40,
  dureePolice: 0.40,
  dureeCombat: 0.25,
}
