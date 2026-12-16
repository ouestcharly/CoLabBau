# CoLabBau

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
