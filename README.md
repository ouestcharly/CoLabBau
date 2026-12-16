# collab.Bau

Co-construire la ville : visionneuse 3D web pour la coordination et la concertation (architecture, urbanisme).
Prototype, étape 1 : tout tourne dans le navigateur, sans serveur.

## Fonctions
- Import IFC (Archicad) et GLB/glTF (Rhino 8), glisser-déposer ou bouton Importer ; plusieurs fichiers se superposent sur la même origine
- Calques par catégorie (murs, dalles…) ou par étage IFC, bouton « Seul »
- Coupes : plan horizontal, coupes X / Y, boîte de coupe 3D, poché sombre
- Vues : perspective, axonométrie, plan, façades N/S/E/O (vues parallèles)
- Styles : maquette blanche, trait, couleurs ; ombres et heure du soleil
- Promenade à hauteur d'œil (ZQSD / flèches, pavé tactile, double-clic pour se déplacer)
- Points de vue enregistrés, croquis sur la vue, annotations épinglées, tchat (local pour l'instant)

## Lancer en local
    python3 -m http.server 8000
puis ouvrir http://localhost:8000

## Publier gratuitement
Settings > Pages > Deploy from branch > main / root.

## Étapes suivantes
- Comptes, tchat et annotations partagés en temps réel (Supabase)
- Stockage des maquettes sur Cloudflare R2
- Conversion IFC en Fragments (That Open) pour les gros modèles

## Fonctions de concertation

- Mode exploration à l'arrivée ; interrupteur « Concertation » pour afficher les avis et le fil en direct
- Avis épinglés sur la maquette (idée, inquiétude, question, remarque), pour / neutre / contre, pouces haut et bas
- Fil façon réseau social (récents, populaires, par catégorie), discussion par avis, statuts fixés par l'animateur
- Questions de l'animateur (choix multiples, note, texte), synthèse (chiffres, catégories, plus soutenus), carte de chaleur, export CSV, « Ce que nous retenons »
- Présentation plein écran (diapositives 3D avec texte) et visite animée ; études d'ombres animées (journée, année)
- Mesures, export PDF A3 à l'échelle en vue parallèle
- Environnement : soleil réel (lieu, date, heure, nord), contexte swisstopo 3D (terrain swissALTI3D via Mapterhorn, bâtiments swissBUILDINGS3D en 3D Tiles, orthophoto SWISSIMAGE drapée), bâtiments OSM en secours
- Données SITG (Genève) drapées sur le terrain : parcelles, bâtiments, recensement architectural, cours d'eau, recherche dans le catalogue, attributs au clic
- Anti-spam côté serveur : limites de débit, messages répétés refusés, champ piège à l'inscription

## Partage (serveur Cloudflare)

Le dossier `worker/` contient le serveur de partage : un Worker Cloudflare qui sert le site et l'API `/api`,
un Durable Object par projet (participants, annotations et réponses, tchat, points de vue, temps réel par WebSocket)
et un bucket R2 pour les maquettes.

Mise en ligne (une fois, dans le compte Cloudflare choisi) :
1. R2 → Créer un bucket nommé `colabbau`.
2. Workers & Pages → Créer → Importer un dépôt Git → `CoLabBau`. Cloudflare lit `wrangler.jsonc` et redéploie à chaque envoi sur `main`.
3. Le site est alors servi à l'adresse du Worker (`https://colabbau.<compte>.workers.dev`), partage compris.

Pour garder aussi la version GitHub Pages reliée au serveur : renseigner `API_DISTANT` dans `index.html`
avec `https://colabbau.<compte>.workers.dev/api`.

Liens : `?p=<projet>` pour les participants, `?p=<projet>&cle=<clé>` pour l'animateur (garder ce lien pour soi).
Essai en local : `npx wrangler dev`.
