// public/app.js
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import { 
    getAuth, connectAuthEmulator, signInWithEmailAndPassword, 
    signOut, onAuthStateChanged 
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";
import { 
    getFirestore, connectFirestoreEmulator, collection, query, where, 
    onSnapshot, doc, addDoc, serverTimestamp, getDocs 
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

// --- Configuration Firebase ---
// Remplacez l'ID du projet si le vôtre est différent
const firebaseConfig = {
    projectId: "cours-enrollment-hp-ba32a",
    apiKey: "fake-api-key-for-emulator" // <-- Ajoutez cette ligne
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

// Connexion aux émulateurs locaux
connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
connectFirestoreEmulator(db, "127.0.0.1", 8081);

// --- Sélection des éléments DOM ---
const viewLogin = document.getElementById("view-login");
const viewDashboard = document.getElementById("view-dashboard");
const loginForm = document.getElementById("login-form");
const loginMessage = document.getElementById("login-message");
const userInfo = document.getElementById("user-info");
const userEmail = document.getElementById("user-email");
const btnLogout = document.getElementById("btn-logout");
const coursesList = document.getElementById("courses-list");
const enrollmentsList = document.getElementById("enrollments-list");

// Variables d'état
let currentUser = null;
let coursesData = {};
let userEnrollments = {};

// --- Authentification ---
loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = document.getElementById("email").value;
    const password = document.getElementById("password").value;
    
    loginMessage.className = "message hidden";
    try {
        await signInWithEmailAndPassword(auth, email, password);
    } catch (error) {
        loginMessage.textContent = "Erreur de connexion : " + error.message;
        loginMessage.className = "message error";
    }
});

btnLogout.addEventListener("click", () => signOut(auth));

onAuthStateChanged(auth, (user) => {
    if (user) {
        currentUser = user;
        userEmail.textContent = user.email;
        userInfo.classList.remove("hidden");
        viewLogin.classList.add("hidden");
        viewDashboard.classList.remove("hidden");
        initDashboardListeners();
    } else {
        currentUser = null;
        userInfo.classList.add("hidden");
        viewDashboard.classList.add("hidden");
        viewLogin.classList.remove("hidden");
        coursesList.innerHTML = "";
        enrollmentsList.innerHTML = "";
    }
});

// --- Logique Firestore (Dashboard) ---
function initDashboardListeners() {
    // 1. Écoute des cours en temps réel
    onSnapshot(collection(db, "courses"), (snapshot) => {
        coursesData = {};
        snapshot.forEach(doc => {
            coursesData[doc.id] = doc.data();
        });
        renderCourses();
    });

    // 2. Écoute des inscriptions de l'utilisateur connecté en temps réel
    const q = query(collection(db, "enrollments"), where("studentId", "==", currentUser.uid));
    onSnapshot(q, (snapshot) => {
        userEnrollments = {};
        snapshot.forEach(doc => {
            userEnrollments[doc.data().courseId] = { id: doc.id, ...doc.data() };
        });
        renderCourses(); // Met à jour les boutons des cours
        renderEnrollments();
    });
}

// --- Rendu : Liste des cours ---
function renderCourses() {
    if (!currentUser) return;
    coursesList.innerHTML = "";

    Object.entries(coursesData).forEach(([id, course]) => {
        const enrollment = userEnrollments[id];
        
        // Déterminer l'état du bouton
        let btnHtml = "";
        if (enrollment) {
            if (enrollment.status === "pending") {
                btnHtml = `<button class="btn-secondary" disabled>En attente...</button>`;
            } else if (enrollment.status === "confirmed") {
                btnHtml = `<button class="btn-secondary" disabled>Déjà inscrit</button>`;
            } else {
                btnHtml = `<button class="btn-primary" onclick="enroll('${id}')">Réessayer</button>`;
            }
        } else if (!course.isOpen) {
            btnHtml = `<button class="btn-secondary" disabled>Cours fermé</button>`;
        } else if (course.availableSeats <= 0) {
            btnHtml = `<button class="btn-secondary" disabled>Complet</button>`;
        } else {
            btnHtml = `<button class="btn-primary" onclick="enroll('${id}')">S'inscrire</button>`;
        }

        const div = document.createElement("div");
        div.className = "course-item";
        div.innerHTML = `
            <div class="course-info">
                <h3>${course.title}</h3>
                <p>${course.description}</p>
                <p><small>Enseignant : ${course.teacher} | Places : <strong>${course.availableSeats} / ${course.maxSeats}</strong></small></p>
            </div>
            <div>${btnHtml}</div>
        `;
        coursesList.appendChild(div);
    });
}

// --- Rendu : Mes inscriptions ---
function renderEnrollments() {
    enrollmentsList.innerHTML = "";
    const entries = Object.entries(userEnrollments);

    if (entries.length === 0) {
        enrollmentsList.innerHTML = "<p>Vous n'avez aucune inscription pour le moment.</p>";
        return;
    }

    entries.forEach(([courseId, data]) => {
        const courseTitle = coursesData[courseId]?.title || courseId;
        let badgeClass = "badge-pending";
        let statusText = "En attente de traitement";
        
        if (data.status === "confirmed") {
            badgeClass = "badge-confirmed";
            statusText = "Confirmée";
        } else if (data.status === "rejected") {
            badgeClass = "badge-rejected";
            statusText = "Refusée" + (data.reason ? ` (${data.reason})` : "");
        }

        const div = document.createElement("div");
        div.className = "course-item";
        div.innerHTML = `
            <div class="course-info">
                <h3>${courseTitle}</h3>
            </div>
            <div>
                <span class="badge ${badgeClass}">${statusText}</span>
            </div>
        `;
        enrollmentsList.appendChild(div);
    });
}

// --- Action : S'inscrire ---
// Rendre la fonction accessible depuis le HTML généré
window.enroll = async (courseId) => {
    if (!currentUser) return;
    try {
        // Le client crée UNIQUEMENT un document "pending"
        // La fonction serverless fera le reste
        await addDoc(collection(db, "enrollments"), {
            studentId: currentUser.uid,
            courseId: courseId,
            status: "pending",
            createdAt: serverTimestamp()
        });
    } catch (error) {
        console.error("Erreur d'inscription :", error);
        alert("Erreur : " + error.message);
    }
};