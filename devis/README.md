# Relance — suivi de devis et relances clients

Logiciel Windows + appli Android pour suivre tes devis et savoir **qui relancer, quand, et dans quel ordre**.

## Ce que fait l'appli

- **Code couleur** sur chaque devis selon le dernier contact avec le client :
  🟢 moins de 7 jours · 🟠 7 à 13 jours · 🔴 14 jours ou plus (seuils réglables).
- **Priorité selon le montant** : ★★★ pour les gros devis (≥ 10 000 €), ★★ (≥ 3 000 €), ★. Les devis à relancer sont classés du plus gros au plus petit.
- **Rappels** : une notification par jour (9 h par défaut) quand des devis sont à relancer — sur Android même appli fermée, sur Windows l'appli reste discrètement près de l'horloge.
- **Relance en un geste** : boutons Appeler / SMS / WhatsApp / Email avec un message de relance déjà rédigé (modifiable dans Réglages), puis « J'ai relancé » enregistre la relance et programme la suivante (2 j, 1 semaine, 2 semaines, 1 mois…).
- **Historique** de chaque devis : relances, réponses du client, notes.
- **Alertes** : validité du devis qui expire, devis relancé 3 fois sans réponse.
- **Signé / Perdu** (avec la raison), et un onglet **Bilan** : taux de signature, délai moyen, montants envoyés/signés par mois, raisons des pertes.
- **Export Excel** (CSV) et **sauvegarde** à transférer entre le PC et le téléphone (l'import fusionne, rien n'est écrasé).
- Sur PC, **sauvegarde automatique** dans `Documents\Relance` à chaque modification.

## Récupérer les fichiers d'installation

Les fichiers sont compilés automatiquement par GitHub à chaque modification du dossier `devis/` :
onglet **Releases** du dépôt → release **« Relance – suivi de devis »**.

### Windows
1. Télécharge `Relance-Installation-1.0.0.exe` et lance-le.
2. Windows peut afficher « Windows a protégé votre ordinateur » (l'appli n'est pas signée par un éditeur payant) : clique **Informations complémentaires → Exécuter quand même**.
3. Relance se lance au démarrage de Windows (désactivable dans Réglages). Fermer la fenêtre la garde près de l'horloge pour les rappels ; clic droit sur l'icône → **Quitter** pour la fermer vraiment.

Variante sans installation : `Relance-Portable-1.0.0.exe`.

### Android
1. Sur le téléphone, ouvre la page de la release et télécharge `Relance.apk`.
2. Ouvre le fichier : Android demande d'autoriser l'installation depuis le navigateur → **Autoriser**, puis **Installer**.
3. Au premier lancement, accepte les **notifications**.

Pour mettre à jour : télécharge le nouvel APK et installe-le par-dessus, tes données sont conservées.

## Passer les données du PC au téléphone (et inversement)

Réglages → **Exporter la sauvegarde** → envoie-toi le fichier (mail, WhatsApp, Drive…) → sur l'autre appareil, Réglages → **Importer une sauvegarde**.

## Pour les développeurs

- `app/` : l'appli (HTML/JS sans dépendance), commune aux deux plateformes. Peut aussi tourner dans un navigateur.
- `electron/` : enveloppe Windows (zone de notification, démarrage auto, sauvegarde dans Documents).
- `capacitor.config.json`, `assets/`, `android-extra/` : enveloppe Android (notifications programmées, partage de fichiers, icônes).
- `.github/workflows/relance.yml` (à la racine du dépôt) : compilation Windows + Android et publication.
- Le keystore `android-extra/signing/relance.keystore` signe l'APK pour que les mises à jour s'installent par-dessus ; il n'est pas destiné au Play Store.

Lancer en local : `npm install` puis `npm start` (Windows), ou servir `app/` avec n'importe quel serveur web.
