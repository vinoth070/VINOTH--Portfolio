/**
 * Firebase Security Rules Emulator Test Suite
 *
 * Run locally on any machine with Java 17+ and Firebase CLI installed:
 *   firebase emulators:exec --only firestore,storage "npm run test:rules"
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  collection,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { ref, uploadBytes, getBytes, deleteObject } from 'firebase/storage';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

const PROJECT_ID = 'vinoth-portfolio-rules-test';
const OWNER_UID = 'owner_uid_verified_123';
const OWNER_EMAIL = 'kalikalivino17@gmail.com';
const ATTACKER_UID = 'attacker_uid_999';

function makeValidPortfolioDoc(uid: string, revision: number, overrides: Record<string, unknown> = {}) {
  return {
    schemaVersion: 1,
    revision,
    customPortraitEnabled: false,
    portraitMeta: {
      label: 'Custom Vinoth Set',
      referenceImageUrl: '/assets/reference.jpg',
      assets: {},
    },
    portfolio: {
      profile: {
        displayName: 'Vinoth',
        heroHeading: 'Hi, I am Vinoth',
        heroTagline: '3D Artist and Web Creator',
        contactCtaLabel: 'Contact Me',
        aboutHeading: 'About Me',
        aboutParagraph: 'Building interactive web and 3D experiences.',
        bioText: '',
        profileImageUrl: '/assets/profile.jpg',
        educationSummary: 'M.Tech CSE',
        email: 'vinoth@example.com',
        contactDestination: 'mailto:vinoth@example.com',
        location: 'India',
        linkedinUrl: 'https://linkedin.com/in/example',
        githubUrl: 'https://github.com/example',
        extraSocials: [],
        resumeUrl: '',
        resumeFileName: '',
        resumeUploadedAt: null,
      },
      skills: [{ id: 's1', name: 'Blender', category: '3D', sortOrder: 0 }],
      education: [
        {
          id: 'e1',
          institution: 'VIT-AP',
          degree: 'M.Tech',
          duration: '2022 - 2027',
          description: 'CSE',
          sortOrder: 0,
        },
      ],
      projects: [],
      services: [],
      activePortraitAssets: null,
      layouts: {},
    },
    updatedAt: serverTimestamp(),
    updatedByUid: uid,
    ...overrides,
  };
}

describe('Vinoth Portfolio Firestore & Storage Security Rules', () => {
  let testEnv: RulesTestEnvironment;

  beforeAll(async () => {
    const firestoreRules = readFileSync(resolve(process.cwd(), 'firestore.rules'), 'utf8');
    const storageRules = readFileSync(resolve(process.cwd(), 'storage.rules'), 'utf8');

    testEnv = await initializeTestEnvironment({
      projectId: PROJECT_ID,
      firestore: { rules: firestoreRules },
      storage: { rules: storageRules },
    });
  });

  beforeEach(async () => {
    await testEnv.clearFirestore();
    await testEnv.clearStorage();
  });

  afterAll(async () => {
    if (testEnv) {
      await testEnv.cleanup();
    }
  });

  it('allows public unauthenticated visitor to GET /portfolio_public/published', async () => {
    await testEnv.withSecurityRulesDisabled(async ctx => {
      await setDoc(
        doc(ctx.firestore(), 'portfolio_public', 'published'),
        makeValidPortfolioDoc(OWNER_UID, 1)
      );
    });

    const anonDb = testEnv.unauthenticatedContext().firestore();
    await assertSucceeds(getDoc(doc(anonDb, 'portfolio_public', 'published')));
  });

  it('denies collection LIST on /portfolio_public and denies reading arbitrary doc IDs', async () => {
    const anonDb = testEnv.unauthenticatedContext().firestore();
    await assertFails(getDocs(collection(anonDb, 'portfolio_public')));
    await assertFails(getDoc(doc(anonDb, 'portfolio_public', 'other')));
  });

  it('denies unauthenticated visitor writes to /portfolio_public/published', async () => {
    const anonDb = testEnv.unauthenticatedContext().firestore();
    await assertFails(
      setDoc(
        doc(anonDb, 'portfolio_public', 'published'),
        makeValidPortfolioDoc(ATTACKER_UID, 1)
      )
    );
  });

  it('denies authenticated non-owner writes even with forged isAdmin/role fields', async () => {
    const attackerDb = testEnv
      .authenticatedContext(ATTACKER_UID, {
        email: 'random@example.com',
        email_verified: true,
      })
      .firestore();

    await assertFails(
      setDoc(
        doc(attackerDb, 'portfolio_public', 'published'),
        makeValidPortfolioDoc(ATTACKER_UID, 1, { isAdmin: true, role: 'admin' })
      )
    );
  });

  it('denies unverified email account claiming owner email (auth spoof check)', async () => {
    const unverifiedOwnerDb = testEnv
      .authenticatedContext(ATTACKER_UID, {
        email: OWNER_EMAIL,
        email_verified: false,
      })
      .firestore();

    await assertFails(
      setDoc(
        doc(unverifiedOwnerDb, 'portfolio_public', 'published'),
        makeValidPortfolioDoc(ATTACKER_UID, 1)
      )
    );
  });

  it('denies client writes to /admins and /portfolio_config (no self-promotion)', async () => {
    const attackerDb = testEnv
      .authenticatedContext(ATTACKER_UID, {
        email: 'random@example.com',
        email_verified: true,
      })
      .firestore();

    await assertFails(
      setDoc(doc(attackerDb, 'admins', ATTACKER_UID), { role: 'owner' })
    );
    await assertFails(
      setDoc(doc(attackerDb, 'portfolio_config', 'owner'), {
        ownerUid: ATTACKER_UID,
      })
    );
    await assertFails(getDoc(doc(attackerDb, 'portfolio_config', 'owner')));
  });

  it('denies public and non-owner reads of /portfolio_private/draft', async () => {
    await testEnv.withSecurityRulesDisabled(async ctx => {
      await setDoc(
        doc(ctx.firestore(), 'portfolio_private', 'draft'),
        makeValidPortfolioDoc(OWNER_UID, 1)
      );
    });

    const anonDb = testEnv.unauthenticatedContext().firestore();
    const attackerDb = testEnv
      .authenticatedContext(ATTACKER_UID, {
        email: 'random@example.com',
        email_verified: true,
      })
      .firestore();

    await assertFails(getDoc(doc(anonDb, 'portfolio_private', 'draft')));
    await assertFails(getDoc(doc(attackerDb, 'portfolio_private', 'draft')));
  });

  it('allows verified owner to create rev 1, update to rev 2, and manage private draft', async () => {
    await testEnv.withSecurityRulesDisabled(async ctx => {
      await setDoc(doc(ctx.firestore(), 'admins', OWNER_UID), { role: 'owner' });
    });

    const ownerDb = testEnv
      .authenticatedContext(OWNER_UID, {
        email: OWNER_EMAIL,
        email_verified: true,
      })
      .firestore();

    const pubRef = doc(ownerDb, 'portfolio_public', 'published');
    const draftRef = doc(ownerDb, 'portfolio_private', 'draft');

    await assertSucceeds(setDoc(pubRef, makeValidPortfolioDoc(OWNER_UID, 1)));
    await assertSucceeds(setDoc(draftRef, makeValidPortfolioDoc(OWNER_UID, 1)));
    await assertSucceeds(getDoc(draftRef));
    await assertSucceeds(updateDoc(pubRef, makeValidPortfolioDoc(OWNER_UID, 2)));
  });

  it('rejects stale revision overwrite, extra shadow keys, forged updatedAt, and deleting published doc', async () => {
    await testEnv.withSecurityRulesDisabled(async ctx => {
      await setDoc(doc(ctx.firestore(), 'admins', OWNER_UID), { role: 'owner' });
      await setDoc(
        doc(ctx.firestore(), 'portfolio_public', 'published'),
        makeValidPortfolioDoc(OWNER_UID, 2)
      );
    });

    const ownerDb = testEnv
      .authenticatedContext(OWNER_UID, {
        email: OWNER_EMAIL,
        email_verified: true,
      })
      .firestore();
    const pubRef = doc(ownerDb, 'portfolio_public', 'published');

    // Stale revision (must be existing.revision + 1 === 3)
    await assertFails(updateDoc(pubRef, makeValidPortfolioDoc(OWNER_UID, 2)));
    // Extra shadow field
    await assertFails(
      updateDoc(pubRef, makeValidPortfolioDoc(OWNER_UID, 3, { isAdmin: true }))
    );
    // Forged client timestamp instead of serverTimestamp()
    await assertFails(
      updateDoc(
        pubRef,
        makeValidPortfolioDoc(OWNER_UID, 3, {
          updatedAt: new Date('2020-01-01T00:00:00Z'),
        })
      )
    );
    // Deleting published portfolio is forbidden
    await assertFails(deleteDoc(pubRef));
  });

  it('enforces Firebase Storage rules: owner-only valid MIME uploads, public reads, deny non-owner & HTML/JS uploads', async () => {
    const ownerStorage = testEnv
      .authenticatedContext(OWNER_UID, {
        email: OWNER_EMAIL,
        email_verified: true,
      })
      .storage();
    const attackerStorage = testEnv
      .authenticatedContext(ATTACKER_UID, {
        email: 'random@example.com',
        email_verified: true,
      })
      .storage();
    const anonStorage = testEnv.unauthenticatedContext().storage();

    const imgBytes = new Uint8Array([137, 80, 78, 71]); // minimal bytes
    const profileRef = ref(ownerStorage, 'portfolio/profile/avatar.png');

    // Owner valid PNG upload succeeds
    await assertSucceeds(
      uploadBytes(profileRef, imgBytes, { contentType: 'image/png' })
    );

    // Public visitor can read uploaded portfolio image
    await assertSucceeds(
      getBytes(ref(anonStorage, 'portfolio/profile/avatar.png'))
    );

    // Owner uploading executable HTML/JS to image path fails
    await assertFails(
      uploadBytes(
        ref(ownerStorage, 'portfolio/profile/xss.html'),
        new Uint8Array([60, 115, 99, 114, 105, 112, 116, 62]),
        { contentType: 'text/html' }
      )
    );

    // Non-owner upload & delete fail
    await assertFails(
      uploadBytes(
        ref(attackerStorage, 'portfolio/profile/hack.png'),
        imgBytes,
        { contentType: 'image/png' }
      )
    );
    await assertFails(
      deleteObject(ref(attackerStorage, 'portfolio/profile/avatar.png'))
    );
  });

  it('enforces /portfolio_resumes rules: owner upload & finalize, public read ready only, deny non-owner & mutation', async () => {
    await testEnv.withSecurityRulesDisabled(async ctx => {
      await setDoc(doc(ctx.firestore(), 'admins', OWNER_UID), { role: 'owner' });
    });

    const ownerDb = testEnv
      .authenticatedContext(OWNER_UID, {
        email: OWNER_EMAIL,
        email_verified: true,
      })
      .firestore();
    const attackerDb = testEnv
      .authenticatedContext(ATTACKER_UID, {
        email: 'random@example.com',
        email_verified: true,
      })
      .firestore();
    const anonDb = testEnv.unauthenticatedContext().firestore();

    const resumeId = 'res_test_1795971541';
    const metaRefOwner = doc(ownerDb, 'portfolio_resumes', resumeId);
    const chunkRefOwner = doc(ownerDb, 'portfolio_resumes', resumeId, 'chunks', '0');

    // Non-owner cannot create resume metadata
    await assertFails(
      setDoc(doc(attackerDb, 'portfolio_resumes', resumeId), {
        fileName: 'evil.pdf',
        contentType: 'application/pdf',
        sizeBytes: 120,
        chunkCount: 1,
        sha256: 'a'.repeat(64),
        status: 'uploading',
        ownerUid: ATTACKER_UID,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );

    // Owner creates uploading metadata & chunk 0
    await assertSucceeds(
      setDoc(metaRefOwner, {
        fileName: 'Vinoth_Resume.pdf',
        contentType: 'application/pdf',
        sizeBytes: 120,
        chunkCount: 1,
        sha256: 'a'.repeat(64),
        status: 'uploading',
        ownerUid: OWNER_UID,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    await assertSucceeds(
      setDoc(chunkRefOwner, {
        index: 0,
        data: 'JVBERi0xLjQ=',
        ownerUid: OWNER_UID,
        createdAt: serverTimestamp(),
      })
    );

    // Public visitor CANNOT read while status == 'uploading'
    await assertFails(getDoc(doc(anonDb, 'portfolio_resumes', resumeId)));
    await assertFails(
      getDoc(doc(anonDb, 'portfolio_resumes', resumeId, 'chunks', '0'))
    );
    // Collection LIST is denied for everyone
    await assertFails(getDocs(collection(anonDb, 'portfolio_resumes')));

    // Owner finalizes uploading -> ready
    await assertSucceeds(
      updateDoc(metaRefOwner, {
        status: 'ready',
        updatedAt: serverTimestamp(),
      })
    );

    // Public visitor CAN now read ready metadata and chunk 0
    await assertSucceeds(getDoc(doc(anonDb, 'portfolio_resumes', resumeId)));
    await assertSucceeds(
      getDoc(doc(anonDb, 'portfolio_resumes', resumeId, 'chunks', '0'))
    );

    // Finalized resume is terminally immutable (cannot revert or tamper)
    await assertFails(
      updateDoc(metaRefOwner, {
        status: 'uploading',
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(
      updateDoc(chunkRefOwner, {
        data: 'TAMPERED',
      })
    );

    // Non-owner cannot delete; owner CAN delete during replacement/removal
    await assertFails(deleteDoc(doc(attackerDb, 'portfolio_resumes', resumeId)));
    await assertSucceeds(deleteDoc(chunkRefOwner));
    await assertSucceeds(deleteDoc(metaRefOwner));
  });
});

