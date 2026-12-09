# Écarts entre le cahier des charges des tableaux de bord et l'existant

Comparaison du *Cahier des charges des tableaux de bord* (7 décembre 2026) avec l'API (`paradis-backend`) et le dashboard (`Paradis-dashboard`) au 9 décembre 2026.

Légende : ✅ conforme · 🟡 partiel · ❌ manquant · ⚠️ contradiction à trancher

## À trancher avant de coder

| # | Sujet | Cahier des charges | Existant | Proposition |
|---|---|---|---|---|
| 1 | Réservation en attente | « ne bloque aucune date » (§8) | Les dates sont retenues pendant les 30 min de paiement | Garder la retenue courte : sinon deux clients paient la même chambre et l'un est remboursé d'office. |
| 2 | Partenaire bloqué | §2 : « connexion refusée avec un message dédié » ; §5 : « données consultables » | Connexion acceptée, espace en lecture seule | Garder la lecture seule (§5), avec le bandeau rouge. |
| 3 | Reversement d'un séjour | J+1 après l'**arrivée** | Après le **départ** + 24 h (la réservation est d'abord « terminée ») | Suivre le CDC : J+1 après l'arrivée. Une annulation reste impossible à moins de 48 h, donc pas de risque. |
| 4 | Délais en heures **ouvrées** (réclamations, 48 h) | Heures ouvrées | Heures calendaires | Ajouter les horaires du support dans les paramètres et compter en heures ouvrées. |
| 5 | Annulation d'un événement par l'organisateur | « comptée ou non dans le compteur » (point à valider) | Non comptée | À décider : paramètre oui / non. |
| 6 | Paiement du checkout | La réservation se fait côté client (§7), mais aucun écran de commande n'est listé dans les trois espaces | Aucun écran de commande n'existe (site ni dashboard) | Demander le CDC v2.0 §9 (parcours de réservation du site public). |

## §2–3 Principes communs

| Exigence | État | Détail |
|---|---|---|
| Rôles, statuts de compte, plusieurs rôles par compte | ✅ | |
| Partenaire en attente : préparation, aucune publication | ✅ | |
| Redirection `/connexion?redirection=` sans session | ✅ | |
| Boutons masqués selon permission, API revérifie | ✅ | |
| Confirmation des actions sensibles, journal d'audit | ✅ | Signature de contrat pas encore dans le journal 🟡 |
| Documents privés par liens temporaires | ✅ | Liens signés |
| **Pagination côté serveur, tri par colonne, filtres dans l'URL** | ❌ | Les listes chargent tout (`fetchAll`) et filtrent dans le navigateur |
| Exports CSV / Excel (participants, relevés, paiements, statistiques) | 🟡 | Paiements, utilisateurs, réservations, partenaires, établissements, réclamations ✅ · participants, relevés partenaire, statistiques ❌ · Excel ❌ |
| **Bulle de l'assistant IA** dans les espaces Client et Partenaire | ❌ | Seulement la page Messagerie du client |
| Emails et documents générés en FR / EN | 🟡 | 5 modèles seulement ; la plupart des emails du CDC n'existent pas (voir §6 Notifications) |
| **PWA** (installation, appareil photo) | 🟡 | Appareil photo pour le scan ✅ ; pas de manifeste ni de service worker |
| Montants FCFA, heure locale de l'établissement | ✅ | |

## §4 Espace Client

| Écran | État | Manque |
|---|---|---|
| Accueil | ✅ | |
| Mes réservations (séjours + billets, onglets) | ✅ | |
| Détail d'une réservation | 🟡 | **Téléchargement de la confirmation et du reçu** ❌ |
| Modifier | 🟡 | Changement de **type de logement** absent de l'écran (l'API le gère) |
| Annuler, règles des boutons 72 h / 48 h | 🟡 | L'écran applique 72 h / 48 h en dur au lieu des règles enregistrées sur la réservation |
| Mes billets (QR, .ics, annulation) | ✅ | |
| Mes locations | 🟡 | **Avenants** ❌ · états des lieux en lecture seule |
| Mes réclamations | 🟡 | Pièces jointes : le CDC veut photos 10 Mo, **vidéos 200 Mo / 3 min**, **PDF / DOCX / XLSX / TXT 20 Mo**, 10 par message ; l'API n'accepte que PDF / JPEG / PNG ≤ 10 Mo |
| Messagerie | ✅ | Assistant = recherche par mots-clés (fournisseur IA non choisi) |
| Paiements (paiements + remboursements) | ✅ | |
| Notifications | 🟡 | **Préférences par type** ❌ |
| Favoris synchronisés | ✅ | |
| Profil, moyen de remboursement | ✅ | Changement d'email ❌ |
| Statut « Remboursement en cours » → « Remboursée » | ❌ | Ces deux statuts ne sont jamais posés ; la réservation reste « Annulée » |

## §5 Espace Partenaire

| Écran | État | Manque |
|---|---|---|
| Tableau de bord (indicateurs, compteur orange dès la 2e) | ✅ | |
| Établissements, galerie, ordre, contrôle automatique | ✅ | |
| Disponibilités | 🟡 | Calendrier unique alors que l'API gère par type de chambre · **dates des réservations confirmées non verrouillées** à la fermeture |
| Réservations, annulation avec motif et pénalité | ✅ | |
| Annulations et avertissements | ✅ | |
| Événements | 🟡 | **Fiche FR / EN** ❌ (un seul titre et une seule description) · motif d'annulation non demandé à l'écran |
| Ventes et participants | 🟡 | **Export de la liste des participants** ❌ · ventes par catégorie à vérifier |
| Contrôle des billets (QR, appareil photo) | ✅ | Saisie de la référence ajoutée |
| Biens, créneaux, demandes de visite | 🟡 | Heure de visite et motif de refus non demandés à l'écran |
| Contrats et loyers | 🟡 | **Contrat généré (PDF)** ❌ · **avenants** ❌ · **résiliation** ❌ · **états des lieux** (actions) ❌ |
| Revenus et reversements | 🟡 | **Relevés exportables** ❌ |
| Réclamations transmises | ✅ | La note de transmission n'est pas visible dans le fil du partenaire |
| Profil, coordonnées de reversement | ✅ | |
| **Compte bloqué : reversements gelés** | ❌ | Les reversements partent même si le partenaire est bloqué |

## §6 Back-office

| Module | État | Manque |
|---|---|---|
| Tableau de bord | 🟡 | **Période personnalisée** (du … au …) ❌ · dépassements en heures ouvrées ❌ |
| Utilisateurs | ✅ | Historique détaillé des réservations sur la fiche à vérifier |
| Partenaires | ✅ | |
| Établissements | 🟡 | **Création par un administrateur** ❌ · disponibilités de tous les établissements ❌ |
| Réservations (exceptionnelles, relogement) | ✅ | |
| Annulations & pénalités, journal des blocages | ✅ | |
| Événements (validation, mise en avant, quotas) | ✅ | |
| Locations & contrats | 🟡 | **Modèles de contrats** ❌ |
| Réclamations | ✅ | Le gestionnaire immobilier gère toutes les réclamations au lieu des seules « locations » 🟡 |
| Assistant IA & messagerie | 🟡 | **Horaires du support** ❌ · IA réelle ❌ |
| Paiements & reversements | 🟡 | **Exports comptables** (au-delà du CSV des paiements) ❌ · gel des reversements d'un partenaire bloqué ❌ |
| Catégories & lieux | ✅ | Lieux : type, mise en avant, description ❌ |
| Contenus | 🟡 | **Mises en avant de l'accueil** ❌ · publication oui / non ❌ · pages vides |
| Médias | ✅ | |
| Notifications & emails | ❌ | Le CDC prévoit des modèles FR / EN pour **tous** les emails et notifications (création de compte, réservation confirmée / modifiée / annulée, remboursement, avertissement, blocage, e-billet, candidature, contrat à signer, loyer, quittance, réclamation…). Aujourd'hui : 5 modèles ; les autres textes sont écrits dans le code et la plupart des emails ne partent pas |
| Rôles & permissions | 🟡 | **Créer de nouveaux rôles** ❌ (6 rôles fixes) · niveaux créer / modifier / supprimer séparés ❌ (regroupés en « gérer ») |
| Paramètres | ✅ | Plus riche que le CDC (règles au choix) ; le formulaire ne montre pas encore tous les types |
| Journal d'audit | ✅ | |

## §7 Matrice des permissions

Conforme à la matrice proposée, sauf : **Gestionnaire immobilier → Réclamations « G (locations) »** : il faudrait limiter ses réclamations à la catégorie location.

## §8 Statuts et règles chiffrées

| Règle | Valeur CDC | Existant |
|---|---|---|
| Statuts des objets (10 statuts de réservation, établissement, événement, annonce, signature, réclamation, paiement, décaissement) | | ✅ (sauf « Remboursement en cours / Remboursée », voir §4) |
| Modification client jusqu'à 72 h | 72 h | ✅ paramètre |
| Annulation client 72 h–48 h | 50 % | ✅ paramètre |
| Frais de service non remboursés si le client annule, remboursés sinon | | ✅ |
| Pénalité partenaire ≥ frais de service, motif obligatoire | | ✅ |
| Blocage à la 4e annulation / 12 mois, force majeure non comptée | | ✅ |
| Reversement séjour | J+1 après l'arrivée | ❌ après le départ (voir « À trancher » n° 3) |
| Rappels de loyer | J-5, J0, J+3 | 🟡 valeurs par défaut J-3, J+1, J+7 et pas de rappel le jour J |
| Première réponse réclamation | 48 h ouvrées | 🟡 48 h calendaires |

## §9 Routes et API

- Routes front : conformes au CDC.
- Endpoints : le CDC donne des **exemples** ; l'API utilise un préfixe par espace (`/me`, `/partner`, `/admin`, `/public`) décidé le 8 décembre, et `/api/v1`. Correspondances : `quote-change` → `GET /me/bookings/:id/change-quote`, `quote-cancel` → `GET …/cancellation-quote`, `/stats/admin?from&to` → `GET /admin/stats?period` (ajouter `from` / `to` pour la période personnalisée).

## Hors de ce document (CDC v2.0 nécessaire)

Parcours de réservation et de paiement du site, achat de billets, candidature à une location, avis et notes, équipements, formulaires publics (contact, circuits, propriétaires, visites), assistant IA pour les visiteurs.
