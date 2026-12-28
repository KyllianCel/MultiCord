# 🛡️ MultiCord

**MultiCord** est un bot Discord multifonction développé en **TypeScript**. Il combine un moteur musical complet (Lavalink v4 + LavaSrc/Deezer) et un système de modération persistant soutenu par une base de données SQLite/Prisma. Ce projet a été réalisé dans le cadre de notre licence informatique.

---

## ✨ Fonctionnalités Principales

### 🎵 Module Musique

* **Moteur Lavalink v4 + LavaSrc (Deezer)** : traitement audio déporté sous Java 21 via `shoukaku` v4, supportant les **pistes, albums et playlists Deezer** (jusqu'à 200 pistes).
* **Interface Interactive** : cartes de lecture enrichies (pochette, durée, file d'attente, volume, mode boucle, demandeur) avec **4 boutons temps réel** (`Pause/Reprendre`, `Skip`, `Loop`, `Stop`) et nettoyage automatique des composants en fin de lecture.
* **Expérience utilisateur & contrôle vocal** : autocomplétion rapide en temps réel, vérification que l'utilisateur se trouve dans le même salon vocal que le bot, et déconnexion automatique en cas d'inactivité ou de salon vide.

### 🛡️ Module Modération & Sécurité

* **Sanctions Persistantes** : enregistrement des avertissements (`Warn`) et de la configuration serveur (`GuildConfig`) dans une base **SQLite** via **Prisma** (`@prisma/adapter-libsql`).
* **Contrôle strict de la hiérarchie** : vérifie les droits du bot **et** la hiérarchie entre le modérateur et la cible (empêche de sanctionner soi-même, le bot, le propriétaire ou un membre de rôle égal/supérieur).
* **Logs centralisés** : journalisation automatique des actions de modération dans le salon configuré via `/setup`.
* **Nettoyage de masse** : suppression globale ou ciblée jusqu'à 100 messages (`/clear`).
* **Contexte serveur** : commandes restreintes aux serveurs Discord (`InteractionContextType.Guild`).

---

## 📜 Liste des Commandes (25)

| Catégorie | Commande | Description |
| :--- | :--- | :--- |
| **Modération** | `/ban` / `/unban` | Bannit ou débannit un membre du serveur (avec autocomplétion des bannis). |
| | `/kick` | Expulse un membre du serveur. |
| | `/mute` / `/unmute` | Met un membre en sourdine (Timeout Discord) ou lève la sourdine. |
| | `/warn` / `/delwarn` | Ajoute ou supprime un avertissement persistant en base de données. |
| | `/clear` | Supprime jusqu'à 100 messages (globalement ou pour un membre ciblé). |
| **Musique** | `/play` | Recherche ou joue une piste, un album ou une playlist Deezer. |
| | `/pause` / `/resume` | Met en pause ou reprend la lecture en cours. |
| | `/skip` | Passe à la musique suivante. |
| | `/stop` | Arrête la musique, vide la file d'attente et quitte le salon vocal. |
| | `/queue` | Affiche la file d'attente, les durées, le volume et le mode boucle. |
| | `/nowplaying` | Affiche la piste en cours avec sa barre de progression en temps réel. |
| | `/volume` | Règle le volume de lecture (`1` à `150 %`). |
| | `/loop` | Active/désactive la répétition (`Désactivé`, `Piste`, `File`). |
| | `/shuffle` | Mélange aléatoirement les pistes à venir. |
| | `/remove` | Retire une piste spécifique de la file d'attente par sa position. |
| **Utilitaire** | `/help` | Affiche toutes les commandes classées par catégorie. |
| | `/ping` | Affiche la latence bot/API Discord, l'état Lavalink, l'uptime et la RAM. |
| | `/userinfo` | Affiche les informations et le nombre d'avertissements d'un membre. |
| | `/warnings` | Liste l'historique des avertissements d'un membre. |
| | `/settings` | Affiche la configuration actuelle du bot sur le serveur. |
| | `/setup` | Configure le salon de logs de modération du serveur. |

---

## 🛠️ Stack Technique & Infrastructure

* **Langage & Runtime** : TypeScript compilé vers `dist/` (Node.js v20+ en production, sans transpileur en mémoire).
* **Librairies Discord & Audio** : `discord.js` v14 et `shoukaku` v4.
* **Base de données** : SQLite via Prisma ORM (`@prisma/adapter-libsql`).
* **Serveur Audio** : Lavalink v4 (Java 21) + plugin `LavaSrc` (Deezer), restreint en écoute locale (`127.0.0.1:2333`).
* **Déploiement & Supervision** : VPS Linux (Ubuntu 24.04), exécution isolée sous un utilisateur système dédié sans privilèges (`multicord`) gérée nativement par **`systemd`** (`lavalink.service`, `multicord-bot.service` et sauvegarde SQLite quotidienne `multicord-db-backup.timer` avec rétention de 14 jours).

---

## 📥 Installation, Build & Déploiement

1. **Pré-requis** : Node.js (v20+), Java 21, un fichier `.env` configuré (`TOKEN`, `CLIENT_ID`, `DATABASE_URL`, `LAVALINK_PASSWORD`) et `lavalink/application.yml` (modèle dans `lavalink/application.yml.example`, non versionné).
2. **Installation & Prisma** :
   ```bash
   npm install --legacy-peer-deps
   npx prisma generate
   npx prisma db push
   ```
3. **Compilation TypeScript (production)** :
   ```bash
   ./node_modules/.bin/tsc && cp -a src/generated dist/generated
   ```
4. **Déploiement global des commandes slash** :
   ```bash
   node --input-type=module -e 'import "dotenv/config"; import d from "./dist/deployGlobalCommands.js"; await d();'
   ```
5. **Lancement** :
   * **Développement** :
     ```bash
     npm run dev
     ```
   * **Production (via `systemd`)** :
     ```bash
     sudo systemctl enable --now lavalink.service multicord-bot.service
     sudo systemctl status lavalink multicord-bot
     ```

---

### 👤 Auteurs

* **Kyllian Celisse**
* **Julien Gosselet**
