# Claro — espagnol, italien, suédois

Application web installable (PWA) pour apprendre l'espagnol, l'italien et le suédois en partant de zéro jusqu'au niveau avancé (A1 → C1). Elle marche hors connexion et ta progression est enregistrée sur le téléphone.

## Contenu

| Langue   | Unités de grammaire | Unités de vocabulaire | Exercices de grammaire | Mots |
|----------|--------------------:|----------------------:|-----------------------:|-----:|
| Espagnol |                  26 |                    20 |                    256 |  400 |
| Italien  |                  24 |                    20 |                    231 |  400 |
| Suédois  |                  24 |                    20 |                    227 |  400 |

Les exercices de vocabulaire sont générés à chaque séance à partir des mots et de leurs phrases d'exemple : QCM dans les deux sens, écoute, écriture, phrases à trous, phrases à reconstituer, dictée, compréhension orale. Ils ne se répètent donc jamais à l'identique.

**Révisions espacées** : chaque mot et chaque exercice réussi revient le lendemain, puis après 2, 4, 8, 16, 32 et 64 jours. Une erreur le fait revenir le jour même. La « Révision du jour » apparaît en haut du parcours.

## Mettre l'appli en ligne avec GitHub Pages (gratuit)

1. Sur github.com, crée un nouveau dépôt (bouton **New**) nommé `claro`, en **Public**.
2. Dans le dépôt, clique sur **uploading an existing file** puis glisse **tout le contenu** de ce dossier (`index.html`, `app.js`, `sw.js`, `manifest.webmanifest`, et les dossiers `data` et `icons`). Valide avec **Commit changes**.
3. Va dans **Settings → Pages**. Sous *Branch*, choisis `main` et `/ (root)`, puis **Save**.
4. Attends 1 à 2 minutes : ton appli est en ligne à `https://TON-PSEUDO.github.io/claro/`.

## L'installer sur Android

1. Ouvre `https://TON-PSEUDO.github.io/claro/` dans **Chrome**.
2. Menu **⋮** → **Installer l'application** (ou « Ajouter à l'écran d'accueil »).
3. Claro apparaît avec son icône parmi tes applis, s'ouvre en plein écran et fonctionne hors connexion.

**Voix** : si une langue ne se lit pas à voix haute, installe la voix dans *Paramètres → Système → Langues → Synthèse vocale → Moteur Google → Installer les données vocales*.

**Micro** : la première fois que tu touches « Parler », autorise le micro. La reconnaissance vocale de Chrome a besoin d'internet.

## Mettre à jour l'appli

Remplace les fichiers dans le dépôt GitHub, puis change la ligne `VERSION` dans `sw.js` (par exemple `claro-v2.0.1`). Ta progression n'est pas touchée.

## Sauvegarde

Onglet **Profil → Sauvegarde → Copier mon code** : garde ce code dans tes notes. Il permet de restaurer ta progression sur un autre téléphone ou après avoir vidé les données de Chrome.
