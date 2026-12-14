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
- **Synchronisation automatique PC ⇄ téléphone**, avec **chiffrement de bout en bout** activable (voir plus bas).
- **Export Excel** (CSV) et **sauvegarde** dans un fichier (l'import fusionne, rien n'est écrasé).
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

## Synchronisation automatique PC ⇄ téléphone

Une fois connecté avec le même compte sur le PC et le téléphone, chaque modification passe d'un appareil à l'autre en quelques secondes (dès qu'il y a internet). Hors connexion, l'appli marche normalement et rattrape la synchro au retour du réseau.

**Qui peut voir tes devis ?** Personne d'autre que toi. Les fichiers d'installation ne contiennent aucune donnée, le serveur ne renvoie à chaque compte que ses propres devis, et les inscriptions sont fermées (seul ton compte existe). Avec le **chiffrement de bout en bout** activé, le serveur ne stocke même que des données illisibles.

### Mise en place (une seule fois, ~5 minutes)

1. Va sur **supabase.com** → *Start your project* → crée un compte (gratuit).
2. **New project** : nom `relance`, choisis un mot de passe de base de données (garde-le de côté, l'appli n'en a pas besoin), région **Europe (Paris ou Frankfurt)** → *Create new project*. Attends 1 à 2 minutes.
3. Menu de gauche **SQL Editor** → *New query* → colle tout le contenu du fichier [`supabase/setup.sql`](supabase/setup.sql) → **Run**. Tu dois voir « Success ».
4. **Authentication → Users → Add user → Create new user** : ton email et un mot de passe, coche **Auto Confirm User** → *Create user*.
5. **Authentication → Sign In / Providers** (ou *Settings*) : désactive **Allow new users to sign up** → *Save*. Ainsi, personne d'autre ne peut créer de compte sur ton serveur.
6. Bouton **Connect** en haut de la page (ou *Project Settings → API Keys / Data API*) : récupère
   - l'**URL du projet** (`https://xxxx.supabase.co`)
   - la clé **anon** ou **publishable** (elle est faite pour être dans l'appli ; ne prends surtout pas la clé *service_role* / *secret*).

### Connecter les appareils

- **Sur le PC** : Réglages → *Synchronisation* → colle l'URL et la clé, ton email et ton mot de passe → **Se connecter**. Tes devis partent sur le serveur.
- Clique sur **Copier le code pour l'autre appareil** et envoie-toi ce code (WhatsApp, mail…).
- **Sur le téléphone** : Réglages → *Synchronisation* → colle le code dans le premier champ (la clé se remplit toute seule), email, mot de passe → **Se connecter**. Les devis du PC arrivent.

Si deux appareils modifient le même devis, c'est la modification la plus récente qui est gardée.

### Chiffrement de bout en bout (facultatif)

Réglages → *Synchronisation* → coche **Chiffrement de bout en bout** → choisis une phrase secrète (8 caractères minimum). Tout est renvoyé chiffré. Sur l'autre appareil, la phrase secrète est demandée une fois.

- Décocher la case désactive le chiffrement (les devis sont renvoyés en clair, toujours protégés par ton compte).
- **Phrase oubliée ?** Tes devis restent sur tes appareils. Dans *Options avancées*, « Repartir des devis de cet appareil » remplace les données du serveur par celles de l'appareil, puis tu peux réactiver le chiffrement avec une nouvelle phrase.

Bon à savoir : sur l'offre gratuite, Supabase met en pause un projet inutilisé pendant une semaine. Si ça arrive, un clic sur *Restore project* dans Supabase le relance, sans perte.

## Sauvegarde dans un fichier

Réglages → **Exporter la sauvegarde** → envoie-toi le fichier (mail, WhatsApp, Drive…) → sur l'autre appareil, Réglages → **Importer une sauvegarde**. Utile comme copie de sécurité, ou pour transférer sans la synchro.

## Pour les développeurs

- `app/` : l'appli (HTML/JS sans dépendance), commune aux deux plateformes. Peut aussi tourner dans un navigateur.
- `app/sync.js` : synchro Supabase (API REST, sans SDK) et chiffrement AES-GCM 256 / PBKDF2 (310 000 itérations) via WebCrypto.
- `app/config.js` : URL et clé du projet Supabase à intégrer d'office (facultatif).
- `supabase/setup.sql` : table `relance_items`, règles RLS (chacun ne voit que ses lignes) et déclencheur « la version la plus récente gagne ».
- `electron/` : enveloppe Windows (zone de notification, démarrage auto, sauvegarde dans Documents).
- `capacitor.config.json`, `assets/`, `android-extra/` : enveloppe Android (notifications programmées, partage de fichiers, icônes).
- `.github/workflows/relance.yml` (à la racine du dépôt) : compilation Windows + Android et publication.
- Le keystore `android-extra/signing/relance.keystore` signe l'APK pour que les mises à jour s'installent par-dessus ; il n'est pas destiné au Play Store.

Lancer en local : `npm install` puis `npm start` (Windows), ou servir `app/` avec n'importe quel serveur web.
