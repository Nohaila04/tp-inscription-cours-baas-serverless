// scripts/test-rules.js
const { initializeTestEnvironment, assertSucceeds, assertFails } = require('@firebase/rules-unit-testing');
const fs = require('fs');

async function main() {
  const testEnv = await initializeTestEnvironment({
    projectId: 'cours-enrollment-hp-ba32a',
    firestore: {
      rules: fs.readFileSync('firestore.rules', 'utf8'),
      host: '127.0.0.1',
      port: 8081,
    },
  });

  const aliceUid = 'alice-uid-123';
  const bobUid = 'bob-uid-456';

  const aliceDb = testEnv.authenticatedContext(aliceUid).firestore();
  const bobDb = testEnv.authenticatedContext(bobUid).firestore();
  const anonDb = testEnv.unauthenticatedContext().firestore();

  // Test 1 : Alice crée une inscription "pending" pour elle-même -> OK
  await assertSucceeds(aliceDb.collection('enrollments').add({
    studentId: aliceUid,
    courseId: 'cloud-computing',
    status: 'pending',
    createdAt: new Date(),
  }));
  console.log('✔ Test 1 : création pending pour soi-même -> OK');

  // Test 2 : Alice crée une inscription "confirmed" -> REFUSÉ
  await assertFails(aliceDb.collection('enrollments').add({
    studentId: aliceUid,
    courseId: 'cloud-computing',
    status: 'confirmed',
    createdAt: new Date(),
  }));
  console.log('✔ Test 2 : création "confirmed" -> REFUSÉE (attendu)');

  // Test 3 : Alice crée une inscription pour Bob -> REFUSÉ
  await assertFails(aliceDb.collection('enrollments').add({
    studentId: bobUid,
    courseId: 'cloud-computing',
    status: 'pending',
    createdAt: new Date(),
  }));
  console.log('✔ Test 3 : création pour un autre étudiant -> REFUSÉE (attendu)');

  // Test 4 : Alice lit son profil -> OK
  await assertSucceeds(aliceDb.collection('students').doc(aliceUid).get());
  console.log('✔ Test 4 : lecture de son propre profil -> OK');

  // Test 5 : Bob lit le profil d’Alice -> REFUSÉ
  await assertFails(bobDb.collection('students').doc(aliceUid).get());
  console.log('✔ Test 5 : lecture du profil d’autrui -> REFUSÉE (attendu)');

  // Test 6 : Utilisateur non authentifié lit les cours -> REFUSÉ
  await assertFails(anonDb.collection('courses').get());
  console.log('✔ Test 6 : lecture des cours sans auth -> REFUSÉE (attendu)');

  // Test 7 : Alice tente d’écrire dans les cours -> REFUSÉ
  await assertFails(aliceDb.collection('courses').doc('cloud-computing').set({ availableSeats: 0 }));
  console.log('✔ Test 7 : écriture dans les cours -> REFUSÉE (attendu)');

  console.log('✅ Tous les tests sont passés.');
  await testEnv.cleanup();
}

main().catch(console.error);