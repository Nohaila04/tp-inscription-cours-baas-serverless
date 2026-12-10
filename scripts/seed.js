// scripts/seed.js
// Initialise les cours de démonstration et les fiches étudiants.
// Prérequis : émulateurs Auth + Firestore en marche, firebase-admin installé.
// Usage : node scripts/seed.js

const { initializeApp } = require("firebase-admin/app");
const { getFirestore, FieldValue } = require("firebase-admin/firestore");
const { getAuth } = require("firebase-admin/auth");

// Redirige le SDK Admin vers les émulateurs locaux (pas la production).
process.env.FIRESTORE_EMULATOR_HOST = "127.0.0.1:8081";
process.env.FIREBASE_AUTH_EMULATOR_HOST = "127.0.0.1:9099";

// Initialisation de l'application Admin.
initializeApp({ projectId: "cours-enrollment-hp-ba32a" });

const db = getFirestore();
const auth = getAuth();

// --- Cours de démonstration (inchangé) ---
const courses = [
  {
    id: "cloud-computing",
    title: "Introduction au Cloud Computing",
    description: "IaaS, PaaS, SaaS, BaaS, FaaS : comprendre les modèles de service.",
    teacher: "Dr. Martin",
    maxSeats: 30,
    availableSeats: 30,
    isOpen: true,
  },
  {
    id: "nosql",
    title: "Bases de données NoSQL",
    description: "Documents, clé-valeur, colonnes, graphes : quand et comment les utiliser.",
    teacher: "Pr. Dubois",
    maxSeats: 25,
    availableSeats: 25,
    isOpen: true,
  },
  {
    id: "serverless",
    title: "Architecture Serverless",
    description: "Fonctions événementielles, FaaS, contraintes et bonnes pratiques.",
    teacher: "Dr. Bernard",
    maxSeats: 1,
    availableSeats: 1,
    isOpen: true,
  },
  {
    id: "web-security",
    title: "Sécurité des applications web",
    description: "OWASP, authentification, autorisation, bonnes pratiques.",
    teacher: "Pr. Petit",
    maxSeats: 15,
    availableSeats: 0,
    isOpen: true,
  },
  {
    id: "devops",
    title: "DevOps et CI/CD",
    description: "Intégration et déploiement continus, automatisation.",
    teacher: "Dr. Moreau",
    maxSeats: 10,
    availableSeats: 10,
    isOpen: false,
  },
];

(async () => {
  console.log("▶ Insertion des cours...");
  const batch = db.batch();
  for (const c of courses) {
    const { id, ...data } = c;
    batch.set(db.collection("courses").doc(id), {
      ...data,
      createdAt: FieldValue.serverTimestamp(),
    });
  }
  await batch.commit();
  console.log(`✔ ${courses.length} cours insérés.`);

  console.log("▶ Synchronisation des fiches étudiants depuis Auth...");
  const list = await auth.listUsers();
  if (list.users.length === 0) {
    console.warn("⚠ Aucun utilisateur Auth. Créez d'abord les comptes de test (Phase 1).");
  }
  for (const u of list.users) {
    await db.collection("students").doc(u.uid).set(
      {
        email: u.email,
        displayName: u.displayName || u.email.split("@")[0],
        createdAt: FieldValue.serverTimestamp(),
      },
      { merge: true }
    );
    console.log(`  ✔ students/${u.uid} (${u.email})`);
  }

  console.log("✅ Seed terminé.");
  process.exit(0);
})().catch((e) => {
  console.error("✘ Erreur :", e);
  process.exit(1);
});