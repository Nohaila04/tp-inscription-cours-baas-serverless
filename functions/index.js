// functions/index.js
const { onDocumentCreated } = require("firebase-functions/v2/firestore");
const { initializeApp } = require("firebase-admin/app");
const { getFirestore, FieldValue } = require("firebase-admin/firestore");

initializeApp();
const db = getFirestore();

exports.processEnrollment = onDocumentCreated("enrollments/{enrollmentId}", async (event) => {
    const snapshot = event.data;
    if (!snapshot) {
        console.log("Aucune donnée associée à l'événement.");
        return;
    }

    const enrollmentData = snapshot.data();
    const enrollmentId = event.params.enrollmentId;
    const courseId = enrollmentData.courseId;
    const studentId = enrollmentData.studentId;

    // --- IDEMPOTENCE ---
    if (enrollmentData.status !== "pending") {
        console.log(`[IGNORÉ] L'inscription ${enrollmentId} a déjà le statut : ${enrollmentData.status}`);
        return;
    }

    const enrollmentRef = db.collection("enrollments").doc(enrollmentId);
    const courseRef = db.collection("courses").doc(courseId);
    const studentRef = db.collection("students").doc(studentId);

    try {
        await db.runTransaction(async (transaction) => {
            
            // 1. Lire les données
            const courseDoc = await transaction.get(courseRef);
            const studentDoc = await transaction.get(studentRef);

            if (!courseDoc.exists) {
                throw new Error(`Le cours ${courseId} n'existe pas.`);
            }

            // LA LIGNE MANQUANTE EST ICI :
            const course = courseDoc.data();
            const studentEmail = studentDoc.exists ? studentDoc.data().email : "inconnu";

            // 2. Vérifier les doublons (Anti-double inscription)
            const duplicateQuery = db.collection("enrollments")
                .where("studentId", "==", studentId)
                .where("courseId", "==", courseId)
                .where("status", "==", "confirmed");
            
            const duplicateSnapshot = await transaction.get(duplicateQuery);

            if (!duplicateSnapshot.empty) {
                transaction.update(enrollmentRef, {
                    status: "rejected",
                    reason: "Déjà inscrit à ce cours",
                    processedAt: FieldValue.serverTimestamp()
                });
                console.log(`[REFUS] Doublon détecté pour ${studentId} (${courseId})`);
                return;
            }

            // 3. Règle métier : Le cours est-il ouvert ?
            if (!course.isOpen) {
                transaction.update(enrollmentRef, {
                    status: "rejected",
                    reason: "Cours fermé",
                    processedAt: FieldValue.serverTimestamp()
                });
                console.log(`[REFUS] Cours fermé pour ${studentEmail} (${courseId})`);
                return;
            }

            // 4. Règle métier : Reste-t-il des places ?
            if (course.availableSeats <= 0) {
                transaction.update(enrollmentRef, {
                    status: "rejected",
                    reason: "Cours complet",
                    processedAt: FieldValue.serverTimestamp()
                });
                console.log(`[REFUS] Cours complet pour ${studentEmail} (${courseId})`);
                return;
            }

            // 5. Si tout est bon : Confirmer et décrémenter
            transaction.update(enrollmentRef, {
                status: "confirmed",
                processedAt: FieldValue.serverTimestamp()
            });

            transaction.update(courseRef, {
                availableSeats: course.availableSeats - 1
            });

            console.log(`[SUCCÈS] Inscription confirmée !`);
            console.log(`📧 E-MAIL SIMULÉ à ${studentEmail} : Votre inscription au cours "${course.title}" est confirmée.`);
        });

    } catch (error) {
        console.error(`[ERREUR] Impossible de traiter l'inscription ${enrollmentId}:`, error);
        await enrollmentRef.update({
            status: "rejected",
            reason: "Erreur interne",
            processedAt: FieldValue.serverTimestamp()
        });
    }
});

const { onSchedule } = require("firebase-functions/v2/scheduler");

// Fonction déclenchée par un minuteur (tous les jours à minuit)
exports.rapportNocturne = onSchedule({
    schedule: "every day 00:00",
    timeZone: "Africa/Casablanca" // Optionnel : pour utiliser votre fuseau horaire
}, async (event) => {
    const db = getFirestore();
    
    // On récupère toutes les inscriptions confirmées
    const snapshot = await db.collection("enrollments").where("status", "==", "confirmed").get();
    
    console.log(`[RAPPORT NOCTURNE] Génération du rapport du jour...`);
    console.log(`[RAPPORT NOCTURNE] Total des inscriptions confirmées : ${snapshot.size}`);
    
    // On affiche le détail dans les logs
    snapshot.forEach(doc => {
        const data = doc.data();
        console.log(`- Cours : ${data.courseId} | Étudiant : ${data.studentId}`);
    });
});