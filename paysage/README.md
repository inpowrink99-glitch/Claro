# Sève — gestion pour entreprises du paysage

Logiciel de gestion pour paysagistes (devis, factures, planning, contrats d'entretien, mode terrain). Il s'utilise sur ordinateur et s'installe sur téléphone comme une application. Il fonctionne hors connexion, et les données sont enregistrées sur l'appareil.

## Ce qu'il fait

| Module | Ce qu'on y trouve |
|---|---|
| **Tableau de bord** | Chiffre d'affaires du mois et de l'année, reste à encaisser, devis en attente, taux de signature, interventions du jour, liste « à faire » (factures en retard à relancer, devis sans réponse depuis 7 jours, contrats à facturer), graphique du CA sur 12 mois |
| **Fil du terrain** | Sur le tableau de bord : qui pointe en ce moment, photos, fins d'intervention signées, et signalements des équipes (problème, matériel manquant, travaux en plus à chiffrer, info). Le bureau répond, marque réglé ou crée le devis en un clic |
| **Planning** | Semaine par équipe, glisser-déposer pour déplacer une intervention, bouton **intempérie** qui reporte les interventions du jour au prochain jour ouvré, vue jour par jour sur téléphone |
| **Mode terrain** (téléphone) | Chaque salarié choisit son nom une fois. Il voit les chantiers du jour de son équipe, avec itinéraire, appel du client, consignes d'accès, **pointage** début/fin, **photos**, notes, et **signature du client** en fin d'intervention |
| **Clients** | Particuliers, entreprises et syndics, collectivités. Fiche avec chantiers, devis, factures, CA et reste dû |
| **Chantiers** | Adresse, surface, consignes, photos avant/après, interventions, et **rentabilité** : montant vendu ou facturé, moins la main-d'œuvre pointée (ou estimée) et les achats |
| **Devis** | Bibliothèque de 40 ouvrages paysage prêts à l'emploi. **Métré** qui calcule les quantités (engazonnement, gazon en rouleaux, haie, massif paillé, terrasse, taille de haie). Sections, remise, acompte, temps de main-d'œuvre estimé, **crédit d'impôt estimé pour le client**. Impression PDF et envoi par e-mail. Un clic pour **planifier** les travaux, créer une **facture d'acompte** ou une **facture de solde** (acomptes déduits automatiquement) |
| **Factures** | Brouillon modifiable, puis validation avec numérotation définitive et continue. Paiements partiels, relance par e-mail préremplie, annulation par **avoir**, mentions légales (pénalités, indemnité de 40 €, décennale) |
| **Attestations fiscales** | Attestation annuelle « services à la personne » par client particulier (crédit d'impôt de 50 % pour les petits travaux de jardinage, plafond de 5 000 €) |
| **Contrats d'entretien** | Saison (par ex. mars à novembre), fréquence de passage, équipe. Génère les passages au planning sur 8 semaines et les factures mensuelles en un clic |
| **Ouvrages et prix** | Bibliothèque modifiable : prix, TVA, temps de main-d'œuvre par unité, éligibilité au crédit d'impôt. Revalorisation de tous les prix d'un pourcentage |
| **Équipes** | Équipes avec une couleur au planning, salariés avec leur coût horaire chargé, heures pointées du mois |
| **Réglages** | Coordonnées et mentions légales, numérotation, délais, sauvegarde et restauration (fichier), données d'exemple |

## L'essayer

Ouvrir `index.html` via un petit serveur web, par exemple :

```
cd paysage
python3 -m http.server 8000
```

puis aller sur http://localhost:8000 et cliquer sur **Découvrir avec des données d'exemple**.

## Le mettre en ligne (GitHub Pages)

Le dossier `paysage` se publie tel quel (Settings → Pages). L'application est alors disponible à l'adresse `https://<compte>.github.io/<dépôt>/paysage/`. Sur téléphone : Chrome → « Installer l'application » ou Safari → « Ajouter à l'écran d'accueil ».

Après une mise à jour des fichiers, changez `VERSION` dans `sw.js`.

## Limites de cette première version

- Les données sont stockées **sur chaque appareil**. Le téléphone d'un ouvrier et l'ordinateur du bureau ne se synchronisent pas encore. Pour vendre le logiciel, la prochaine étape est un serveur avec comptes utilisateurs et synchronisation.
- Le PDF passe par la fonction « Imprimer → Enregistrer en PDF » du navigateur. L'e-mail s'ouvre prérempli, et on y joint soi-même le PDF.
- Pas encore de lien avec la comptabilité (export FEC), ni de facturation électronique (obligatoire pour la réception des factures dès septembre 2026, et pour l'émission par les PME à partir de 2027).
