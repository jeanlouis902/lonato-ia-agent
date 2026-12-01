# LONATO IA · Agent Loto 5/90 Togo

Application web progressive (PWA) hors-ligne pour analyser les tirages **Loto 5/90 de la LONATO (Togo)**, choisir ses boules par jour de la semaine, générer des combinaisons intelligentes (`NAP 1-5`, `Permutations`, `Banker`, `Turbo`) et vérifier ses tickets.

> **Jeu responsable :** Les tirages officiels de la LONATO sont aléatoires et indépendants. Cet outil est destiné à l'analyse statistique et à l'organisation des tickets ; aucune intelligence artificielle ne peut garantir de numéros gagnants.

## Utilisation rapide

- **Sur PC (sans serveur) :** ouvrez `index.html` dans votre navigateur.
- **Sur PC + Téléphone (Wi-Fi) :**
  ```bash
  node server.js
  ```
- **En ligne / Android (GitHub Pages) :** activez *Settings → Pages → Deploy from a branch (`main` / `/root`)* sur votre dépôt GitHub, puis ouvrez le lien sur Chrome Android et sélectionnez **« Installer l'application »**.

## Tests

```bash
node --test tests/engine.test.js
```
