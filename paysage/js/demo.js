// Sève — bibliothèque d'ouvrages paysage par défaut et données d'exemple.
"use strict";

// [catégorie, libellé, unité, prix HT, TVA, temps main-d'œuvre (h / unité), éligible SAP]
const CATALOGUE_BASE = [
  ["Entretien", "Tonte de pelouse avec ramassage", "m²", 0.18, 20, 0.004, true],
  ["Entretien", "Tonte de pelouse mulching", "m²", 0.14, 20, 0.003, true],
  ["Entretien", "Scarification et regarnissage de pelouse", "m²", 0.95, 20, 0.012, true],
  ["Entretien", "Désherbage manuel des massifs", "m²", 2.4, 20, 0.05, true],
  ["Entretien", "Ramassage des feuilles", "forfait", 85, 20, 1.5, true],
  ["Entretien", "Débroussaillage", "m²", 0.6, 20, 0.01, true],
  ["Entretien", "Passage d'entretien (main-d'œuvre jardinier)", "h", 42, 20, 1, true],
  ["Taille", "Taille de haie (2 faces + dessus), hauteur < 2 m", "ml", 4.5, 20, 0.08, true],
  ["Taille", "Taille de haie (2 faces + dessus), hauteur 2 à 3 m", "ml", 7.5, 20, 0.13, true],
  ["Taille", "Taille d'arbustes en forme", "u", 18, 20, 0.35, true],
  ["Taille", "Taille de fruitiers", "u", 45, 20, 0.8, true],
  ["Taille", "Élagage d'arbre (sur corde ou nacelle)", "u", 380, 20, 5, false],
  ["Taille", "Abattage d'arbre avec démontage", "u", 650, 20, 8, false],
  ["Taille", "Rognage de souche", "u", 120, 20, 1.5, false],
  ["Évacuation", "Évacuation des déchets verts en déchetterie", "m³", 32, 20, 0.3, true],
  ["Évacuation", "Broyage des branchages sur place", "h", 75, 20, 1, false],
  ["Création", "Préparation du sol (décompactage, affinage)", "m²", 3.2, 20, 0.04, false],
  ["Création", "Apport de terre végétale (fourniture et mise en œuvre)", "m³", 58, 20, 0.6, false],
  ["Création", "Engazonnement par semis (semences comprises)", "m²", 4.8, 20, 0.05, false],
  ["Création", "Pose de gazon en rouleaux (fourniture comprise)", "m²", 14, 20, 0.1, false],
  ["Création", "Pose de toile de paillage", "m²", 3.5, 20, 0.04, false],
  ["Création", "Paillage écorces de pin (fourniture et pose, 7 cm)", "m²", 6.8, 20, 0.04, false],
  ["Création", "Bordure acier pour massif", "ml", 24, 20, 0.2, false],
  ["Plantation", "Plantation de haie (plants en godet, 3/ml)", "ml", 28, 20, 0.25, false],
  ["Plantation", "Plantation d'arbuste en conteneur (fourniture comprise)", "u", 32, 20, 0.3, false],
  ["Plantation", "Plantation d'arbre tige 10/12 avec tuteurage", "u", 210, 20, 1.5, false],
  ["Plantation", "Vivaces en godet (fourniture et plantation)", "u", 7.5, 20, 0.08, false],
  ["Maçonnerie", "Terrasse en dalles sur lit de sable stabilisé", "m²", 95, 20, 1, false],
  ["Maçonnerie", "Terrasse bois pin classe 4 sur lambourdes", "m²", 140, 20, 1.4, false],
  ["Maçonnerie", "Allée en pavés béton", "m²", 85, 20, 0.9, false],
  ["Maçonnerie", "Allée gravillonnée (géotextile + 5 cm)", "m²", 28, 20, 0.25, false],
  ["Maçonnerie", "Bordure béton posée sur béton", "ml", 32, 20, 0.3, false],
  ["Maçonnerie", "Muret en pierre sèche", "ml", 220, 20, 3, false],
  ["Arrosage", "Arrosage automatique enterré (par zone)", "u", 450, 20, 4, false],
  ["Arrosage", "Programmateur arrosage", "u", 180, 20, 0.5, false],
  ["Arrosage", "Mise en route / hivernage arrosage", "forfait", 95, 20, 1.2, true],
  ["Clôture", "Clôture panneaux rigides H 1,53 m", "ml", 68, 20, 0.5, false],
  ["Clôture", "Portillon assorti", "u", 420, 20, 2, false],
  ["Divers", "Déplacement et installation de chantier", "forfait", 60, 20, 0.5, false],
  ["Divers", "Location mini-pelle avec chauffeur", "jour", 520, 20, 8, false]
];

function defaultCatalogue() {
  return CATALOGUE_BASE.map(([categorie, libelle, unite, pu, tva, temps, sap]) => ({ id: uid(), categorie, libelle, unite, pu, tva, temps, sap }));
}

function seedDemo() {
  const d = emptyDB();
  d.settings = Object.assign(d.settings, {
    societe: "Les Jardins du Val", forme: "SARL au capital de 10 000 €", adresse: "12 chemin des Prés", cp: "69380", ville: "Lozanne",
    tel: "04 78 00 00 00", email: "contact@jardinsduval.fr", siret: "123 456 789 00012", tvaIntra: "FR12123456789",
    iban: "FR76 3000 1007 9412 3456 7890 185", bic: "BDFEFRPPXXX", assurance: "Décennale n° 000000 – Assureur Exemple",
    sapNumero: "SAP123456789"
  });
  d.catalogue = defaultCatalogue();
  const cat = l => d.catalogue.find(c => c.libelle.startsWith(l));
  const line = (l, qte) => { const c = cat(l); return { id: uid(), type: "ligne", libelle: c.libelle, unite: c.unite, qte, pu: c.pu, tva: c.tva, temps: c.temps, sap: c.sap }; };
  const titre = t => ({ id: uid(), type: "titre", libelle: t });

  const e1 = { id: uid(), nom: "Équipe Création", couleur: "#2f7d4a" }, e2 = { id: uid(), nom: "Équipe Entretien", couleur: "#2563a8" };
  d.equipes = [e1, e2];
  d.employes = [
    { id: uid(), nom: "Julien Martin", role: "Chef d'équipe", equipeId: e1.id, cout: 28 },
    { id: uid(), nom: "Kevin Dubois", role: "Ouvrier paysagiste", equipeId: e1.id, cout: 22 },
    { id: uid(), nom: "Sarah Leroy", role: "Cheffe d'équipe", equipeId: e2.id, cout: 27 },
    { id: uid(), nom: "Tom Girard", role: "Apprenti", equipeId: e2.id, cout: 14 }
  ];

  const C = (o) => Object.assign({ id: uid(), createdAt: today(), notes: "", email: "", tel: "", civilite: "" }, o);
  const c1 = C({ type: "particulier", civilite: "M. et Mme", nom: "Bernard", prenom: "", adresse: "4 allée des Tilleuls", cp: "69380", ville: "Lozanne", tel: "06 12 34 56 78", email: "bernard@example.com", source: "Bouche à oreille" });
  const c2 = C({ type: "particulier", civilite: "Mme", nom: "Petit", prenom: "Claire", adresse: "18 route de Lyon", cp: "69210", ville: "L'Arbresle", tel: "06 98 76 54 32", source: "Site internet" });
  const c3 = C({ type: "pro", societe: "Résidence Les Coteaux (syndic Foncia)", nom: "Résidence Les Coteaux", adresse: "2 rue du Stade", cp: "69140", ville: "Rillieux-la-Pape", tel: "04 72 00 00 00", source: "Appel d'offres" });
  const c4 = C({ type: "collectivite", societe: "Mairie de Civrieux", nom: "Mairie de Civrieux", adresse: "Place de la Mairie", cp: "69380", ville: "Civrieux-d'Azergues", tel: "04 78 43 00 00" });
  const c5 = C({ type: "particulier", civilite: "M.", nom: "Rousseau", prenom: "Marc", adresse: "7 impasse du Lavoir", cp: "69380", ville: "Chessy", tel: "06 11 22 33 44", source: "Panneau de chantier" });
  d.clients = [c1, c2, c3, c4, c5];

  const S = (o) => Object.assign({ id: uid(), createdAt: today(), photos: [], notes: "", statut: "en_cours" }, o);
  const s1 = S({ clientId: c1.id, nom: "Création jardin arrière", adresse: c1.adresse, cp: c1.cp, ville: c1.ville, surface: 450, statut: "en_cours", notes: "Accès par le portail latéral, largeur 1,20 m. Chien dans le jardin." });
  const s2 = S({ clientId: c2.id, nom: "Entretien annuel", adresse: c2.adresse, cp: c2.cp, ville: c2.ville, surface: 800, statut: "en_cours" });
  const s3 = S({ clientId: c3.id, nom: "Espaces verts résidence", adresse: c3.adresse, cp: c3.cp, ville: c3.ville, surface: 3200, statut: "en_cours" });
  const s4 = S({ clientId: c4.id, nom: "Fleurissement place de l'église", adresse: c4.adresse, cp: c4.cp, ville: c4.ville, surface: 120, statut: "a_planifier" });
  const s5 = S({ clientId: c5.id, nom: "Terrasse et allée", adresse: c5.adresse, cp: c5.cp, ville: c5.ville, surface: 60, statut: "prospect" });
  d.chantiers = [s1, s2, s3, s4, s5];

  db = d; // nextNumber lit db
  const t = today();
  const dv = (o) => Object.assign({ id: uid(), remise: 0, acompte: 30, notes: "", factureIds: [] }, o);
  const D1 = dv({ numero: nextNumber("devis", addDays(t, -40)), clientId: c1.id, chantierId: s1.id, date: addDays(t, -40), validite: addDays(t, -10), objet: "Création du jardin arrière", statut: "accepte",
    lignes: [titre("Préparation"), line("Déplacement", 1), line("Préparation du sol", 300), line("Apport de terre", 15),
      titre("Engazonnement et massifs"), line("Engazonnement par semis", 240), line("Pose de toile", 60), line("Paillage écorces", 60), line("Plantation d'arbuste", 18), line("Bordure acier", 35),
      titre("Terrasse"), line("Terrasse en dalles", 22)] });
  const D2 = dv({ numero: nextNumber("devis", addDays(t, -6)), clientId: c5.id, chantierId: s5.id, date: addDays(t, -6), validite: addDays(t, 24), objet: "Terrasse bois et allée gravillonnée", statut: "envoye",
    lignes: [line("Terrasse bois", 28), line("Allée gravillonnée", 25), line("Bordure béton", 30), line("Évacuation des déchets", 4)] });
  const D3 = dv({ numero: nextNumber("devis", addDays(t, -2)), clientId: c4.id, chantierId: s4.id, date: addDays(t, -2), validite: addDays(t, 28), objet: "Fleurissement et paillage place de l'église", statut: "brouillon",
    lignes: [line("Vivaces en godet", 140), line("Paillage écorces", 120), line("Arrosage automatique", 2)] });
  d.devis = [D1, D2, D3];

  // Factures sur 12 mois (contrats et chantiers) pour remplir le tableau de bord.
  const F = (o) => { const f = Object.assign({ id: uid(), statut: "emise", paiements: [], remise: 0, notes: "" }, o); f.echeance = addDays(f.date, 30); return f; };
  const fs = [];
  const now = parseISO(t);
  for (let m = 11; m >= 0; m--) {
    const dd = new Date(now.getFullYear(), now.getMonth() - m, m ? 28 : Math.max(1, Math.min(now.getDate() - 1, 10))); const date = iso(dd);
    const saison = [0, 1, 10, 11].includes(dd.getMonth()) ? 0.4 : 1;
    const f1 = F({ clientId: c2.id, chantierId: s2.id, date, objet: `Entretien du jardin – ${MOIS[dd.getMonth()]}`, lignes: [line("Passage d'entretien", Math.round(8 * saison) || 2), line("Tonte de pelouse avec ramassage", Math.round(1600 * saison))] });
    if (m > 0) f1.paiements.push({ id: uid(), date: addDays(date, 12), montant: totals(f1).ttc, mode: "Virement" });
    if (m > 0) { const f2 = F({ clientId: c3.id, chantierId: s3.id, date, objet: `Contrat espaces verts – ${MOIS[dd.getMonth()]}`, lignes: [line("Passage d'entretien", Math.round(30 * saison)), line("Taille de haie (2 faces + dessus), hauteur < 2", Math.round(120 * saison))] });
    if (m > 1) f2.paiements.push({ id: uid(), date: addDays(date, 25), montant: totals(f2).ttc, mode: "Virement" });
    fs.push(f2); }
    fs.push(f1);
    if (m % 3 === 0 && m > 0) {
      const f3 = F({ clientId: c5.id, date, objet: "Élagage et évacuation", lignes: [line("Élagage", 2), line("Évacuation des déchets", 6)] });
      if (m > 3) f3.paiements.push({ id: uid(), date: addDays(date, 20), montant: totals(f3).ttc, mode: "Chèque" });
      fs.push(f3);
    }
  }
  const acompte = F({ clientId: c1.id, chantierId: s1.id, devisId: D1.id, date: addDays(t, -35), type: "acompte", objet: `Acompte de 30 % sur devis ${D1.numero}`,
    lignes: [{ id: uid(), type: "ligne", libelle: `Acompte 30 % – devis ${D1.numero}`, unite: "forfait", qte: 1, pu: round2(totals(D1).htNet * 0.3), tva: 20, temps: 0, sap: false }] });
  acompte.paiements.push({ id: uid(), date: addDays(t, -33), montant: totals(acompte).ttc, mode: "Virement" });
  D1.factureIds.push(acompte.id);
  fs.push(acompte);
  // Une facture en retard
  const late = F({ clientId: c4.id, chantierId: s4.id, date: addDays(t, -50), objet: "Taille des massifs municipaux", lignes: [line("Taille d'arbustes", 40), line("Évacuation des déchets", 3)] });
  fs.push(late);
  fs.sort((a, b) => a.date.localeCompare(b.date)).forEach(f => f.numero = nextNumber("facture", f.date));
  d.factures = fs;

  d.contrats = [
    { id: uid(), clientId: c2.id, chantierId: s2.id, libelle: "Entretien complet du jardin", montantHT: 240, tva: 20, sap: true, moisDebut: 3, moisFin: 11, frequence: 14, equipeId: e2.id, duree: 4, actif: true, prestations: "Tonte, taille des haies 2 fois par an, désherbage des massifs, ramassage des feuilles à l'automne." },
    { id: uid(), clientId: c3.id, chantierId: s3.id, libelle: "Contrat espaces verts résidence", montantHT: 1150, tva: 20, sap: false, moisDebut: 1, moisFin: 12, frequence: 7, equipeId: e2.id, duree: 7, actif: true, prestations: "Tonte, entretien des massifs, taille des haies, ramassage des feuilles, nettoyage des allées." }
  ];

  // Planning de la semaine en cours et de la suivante
  const mon = mondayOf(t);
  const I = (o) => Object.assign({ id: uid(), statut: "prevu", notes: "", photos: [], pointages: [], duree: 7 }, o);
  const ints = [];
  for (let i = 0; i < 10; i++) {
    const day = addDays(mon, i < 5 ? i : i + 2);
    ints.push(I({ date: day, equipeId: e1.id, chantierId: s1.id, libelle: i < 3 ? "Préparation du sol et apport de terre" : i < 6 ? "Terrasse en dalles" : "Plantations et paillage", duree: 8 }));
  }
  for (const k of [0, 2, 4, 7, 9]) ints.push(I({ date: addDays(mon, k < 5 ? k : k + 2), equipeId: e2.id, chantierId: s3.id, contratId: d.contrats[1].id, libelle: "Entretien résidence", duree: 7 }));
  ints.push(I({ date: addDays(mon, 3), equipeId: e2.id, chantierId: s2.id, contratId: d.contrats[0].id, libelle: "Passage d'entretien", duree: 4 }));
  ints.push(I({ date: addDays(mon, 1), equipeId: e2.id, chantierId: s5.id, libelle: "Métré terrasse et allée", duree: 1.5 }));
  for (const x of ints) if (x.date < t) x.statut = "fait";
  d.interventions = ints;
  d.depenses = [
    { id: uid(), date: addDays(t, -30), chantierId: s1.id, libelle: "Terre végétale 15 m³", montant: 540 },
    { id: uid(), date: addDays(t, -12), chantierId: s1.id, libelle: "Dalles grès cérame 24 m²", montant: 1180 }
  ];
  return d;
}
