import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, isFirestoreOfflineError, OperationType } from './firebase';
import {
  LIMITS,
  type AutomationRule,
  type ContentKind,
  type CueKind,
  type OverlayTheme,
  type Sermon,
  type SermonCue,
  type SermonStatus,
  type SocialItem,
  type SocialStatus,
} from '../types';

function clamp(val: string | undefined | null, max: number): string {
  return String(val ?? '').slice(0, max);
}

function clampNum(val: number, min: number, max: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
}

function sanitizeCue(cue: SermonCue): SermonCue {
  const validKinds: CueKind[] = ['verse', 'point', 'quote', 'lower-third', 'camera', 'announcement', 'note'];
  return {
    id: clamp(cue.id.replace(/[^a-zA-Z0-9_-]/g, ''), 80) || `cue_${Date.now()}`,
    kind: validKinds.includes(cue.kind) ? cue.kind : 'point',
    title: clamp(cue.title, LIMITS.CUE_TITLE_MAX),
    body: clamp(cue.body, LIMITS.CUE_BODY_MAX),
    subtitle: clamp(cue.subtitle, LIMITS.CUE_SUBTITLE_MAX),
    obsScene: clamp(cue.obsScene, LIMITS.SCENE_MAX),
    cameraId: clamp(cue.cameraId, 64),
  };
}

export async function ensureUserRootDocs(user: User, churchName: string): Promise<{ churchName: string }> {
  const uid = user.uid;
  const rootPath = `users/${uid}`;
  const privatePath = `users/${uid}/private/info`;

  let resolvedChurch = churchName;
  try {
    const rootRef = doc(db, 'users', uid);
    const rootSnap = await getDoc(rootRef);
    if (!rootSnap.exists()) {
      await setDoc(rootRef, {
        ownerId: uid,
        displayName: clamp(user.displayName || 'Media Operator', LIMITS.DISPLAY_NAME_MAX),
        churchName: clamp(churchName || 'Nyakisi RGC', LIMITS.CHURCH_NAME_MAX),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const data = rootSnap.data();
      if (typeof data.churchName === 'string' && data.churchName.trim()) {
        if (data.churchName.trim() === 'Grace Sanctuary') {
          resolvedChurch = 'Nyakisi RGC';
          await setDoc(
            rootRef,
            { churchName: 'Nyakisi RGC', updatedAt: serverTimestamp() },
            { merge: true },
          );
        } else {
          resolvedChurch = data.churchName;
        }
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, rootPath);
  }

  try {
    const privRef = doc(db, 'users', uid, 'private', 'info');
    const privSnap = await getDoc(privRef);
    if (!privSnap.exists()) {
      await setDoc(privRef, {
        ownerId: uid,
        email: clamp(user.email || '', LIMITS.EMAIL_MAX),
        defaultObsUrl: 'ws://localhost:4455',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, privatePath);
  }

  return { churchName: resolvedChurch };
}

export async function updateChurchNameCloud(uid: string, churchName: string, displayName: string): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      churchName: clamp(churchName, LIMITS.CHURCH_NAME_MAX),
      displayName: clamp(displayName, LIMITS.DISPLAY_NAME_MAX),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

// ── Sermons ───────────────────────────────────────────────────────────────

export async function fetchUserSermons(uid: string): Promise<Sermon[]> {
  const path = `users/${uid}/sermons`;
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(60));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const x = d.data();
      return {
        id: d.id,
        title: String(x.title || ''),
        speaker: String(x.speaker || ''),
        series: String(x.series || ''),
        serviceDate: String(x.serviceDate || ''),
        keyPassage: String(x.keyPassage || ''),
        status: (['draft', 'ready', 'archived'].includes(x.status) ? x.status : 'draft') as SermonStatus,
        obsScene: String(x.obsScene || ''),
        notes: String(x.notes || ''),
        cues: Array.isArray(x.cues) ? (x.cues as SermonCue[]).map(sanitizeCue) : [],
        updatedAtMs: x.updatedAt?.toMillis?.() || Date.now(),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveSermonCloud(uid: string, sermon: Sermon, isNew: boolean): Promise<void> {
  const safeId = sermon.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, LIMITS.ID_MAX);
  const path = `users/${uid}/sermons/${safeId}`;
  const validDate = LIMITS.DATE_PATTERN.test(sermon.serviceDate) ? sermon.serviceDate : '';
  const sanitizedCues = sermon.cues.slice(0, LIMITS.CUES_MAX).map(sanitizeCue);

  try {
    const ref = doc(db, 'users', uid, 'sermons', safeId);
    if (isNew) {
      await setDoc(ref, {
        ownerId: uid,
        title: clamp(sermon.title.trim() || 'Untitled Sermon', LIMITS.SERMON_TITLE_MAX),
        speaker: clamp(sermon.speaker, LIMITS.SPEAKER_MAX),
        series: clamp(sermon.series, LIMITS.SERIES_MAX),
        serviceDate: validDate,
        keyPassage: clamp(sermon.keyPassage, LIMITS.KEY_PASSAGE_MAX),
        status: sermon.status,
        obsScene: clamp(sermon.obsScene, LIMITS.SCENE_MAX),
        notes: clamp(sermon.notes, LIMITS.NOTES_MAX),
        cues: sanitizedCues,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        title: clamp(sermon.title.trim() || 'Untitled Sermon', LIMITS.SERMON_TITLE_MAX),
        speaker: clamp(sermon.speaker, LIMITS.SPEAKER_MAX),
        series: clamp(sermon.series, LIMITS.SERIES_MAX),
        serviceDate: validDate,
        keyPassage: clamp(sermon.keyPassage, LIMITS.KEY_PASSAGE_MAX),
        status: sermon.status,
        obsScene: clamp(sermon.obsScene, LIMITS.SCENE_MAX),
        notes: clamp(sermon.notes, LIMITS.NOTES_MAX),
        cues: sanitizedCues,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function restoreSermonCloud(uid: string, sermonId: string): Promise<void> {
  const path = `users/${uid}/sermons/${sermonId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'sermons', sermonId), {
      status: 'draft',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteSermonCloud(uid: string, sermonId: string): Promise<void> {
  const path = `users/${uid}/sermons/${sermonId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'sermons', sermonId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// ── Custom Themes ─────────────────────────────────────────────────────────

export async function fetchUserThemes(uid: string): Promise<OverlayTheme[]> {
  const path = `users/${uid}/themes`;
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(40));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const x = d.data();
      return {
        id: d.id,
        name: String(x.name || 'Custom Theme'),
        isPreset: false,
        layout: x.layout || 'fullscreen',
        transition: x.transition || 'rise',
        transitionMs: Number(x.transitionMs ?? 400),
        backgroundId: String(x.backgroundId || 'golden-sanctuary'),
        customBgUrl: String(x.customBgUrl || ''),
        fontFamily: x.fontFamily || 'serif',
        fontSize: Number(x.fontSize ?? 42),
        lineHeight: Number(x.lineHeight ?? 1.4),
        letterSpacing: Number(x.letterSpacing ?? 0.01),
        textAlign: x.textAlign || 'center',
        textColor: String(x.textColor || '#F8F6F1'),
        accentColor: String(x.accentColor || '#E4B352'),
        panelColor: String(x.panelColor || '#0B0D11'),
        panelOpacity: Number(x.panelOpacity ?? 0.3),
        backdropBlur: Number(x.backdropBlur ?? 8),
        scrimOpacity: Number(x.scrimOpacity ?? 0.5),
        shadowStrength: Number(x.shadowStrength ?? 0.7),
        borderRadius: Number(x.borderRadius ?? 12),
        showVerseNumbers: Boolean(x.showVerseNumbers),
        showTranslation: Boolean(x.showTranslation),
        transparentBg: Boolean(x.transparentBg),
        chromaKey: Boolean(x.chromaKey),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveThemeCloud(uid: string, theme: OverlayTheme, isNew: boolean): Promise<void> {
  const safeId = theme.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, LIMITS.ID_MAX);
  const path = `users/${uid}/themes/${safeId}`;
  const payload = {
    name: clamp(theme.name.trim() || 'Custom Theme', LIMITS.THEME_NAME_MAX),
    layout: theme.layout,
    transition: theme.transition,
    transitionMs: clampNum(theme.transitionMs, 0, 3000),
    backgroundId: clamp(theme.backgroundId, LIMITS.BG_ID_MAX),
    customBgUrl: clamp(theme.customBgUrl, LIMITS.CUSTOM_BG_MAX),
    fontFamily: theme.fontFamily,
    fontSize: clampNum(theme.fontSize, 18, 96),
    lineHeight: clampNum(theme.lineHeight, 1.0, 2.2),
    letterSpacing: clampNum(theme.letterSpacing, -0.05, 0.25),
    textAlign: theme.textAlign,
    textColor: clamp(theme.textColor, LIMITS.COLOR_MAX),
    accentColor: clamp(theme.accentColor, LIMITS.COLOR_MAX),
    panelColor: clamp(theme.panelColor, LIMITS.COLOR_MAX),
    panelOpacity: clampNum(theme.panelOpacity, 0, 1),
    backdropBlur: clampNum(theme.backdropBlur, 0, 32),
    scrimOpacity: clampNum(theme.scrimOpacity, 0, 0.95),
    shadowStrength: clampNum(theme.shadowStrength, 0, 1),
    borderRadius: clampNum(theme.borderRadius, 0, 40),
    showVerseNumbers: Boolean(theme.showVerseNumbers),
    showTranslation: Boolean(theme.showTranslation),
    transparentBg: Boolean(theme.transparentBg),
    chromaKey: Boolean(theme.chromaKey),
  };

  try {
    const ref = doc(db, 'users', uid, 'themes', safeId);
    if (isNew) {
      await setDoc(ref, {
        ownerId: uid,
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        ...payload,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteThemeCloud(uid: string, themeId: string): Promise<void> {
  const path = `users/${uid}/themes/${themeId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'themes', themeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// ── Social Items ──────────────────────────────────────────────────────────

export async function fetchSocialItems(uid: string): Promise<SocialItem[]> {
  const path = `users/${uid}/socialItems`;
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(80));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const x = d.data();
      return {
        id: d.id,
        platform: x.platform || 'prayer',
        author: String(x.author || ''),
        handle: String(x.handle || ''),
        message: String(x.message || ''),
        status: (x.status || 'pending') as SocialStatus,
        starred: Boolean(x.starred),
        createdAtMs: x.createdAt?.toMillis?.() || Date.now(),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createSocialItemCloud(uid: string, item: SocialItem): Promise<void> {
  const safeId = item.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, LIMITS.ID_MAX);
  const path = `users/${uid}/socialItems/${safeId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'socialItems', safeId), {
      ownerId: uid,
      platform: item.platform,
      author: clamp(item.author.trim() || 'Guest', LIMITS.AUTHOR_MAX),
      handle: clamp(item.handle, LIMITS.HANDLE_MAX),
      message: clamp(item.message.trim() || '...', LIMITS.MESSAGE_MAX),
      status: item.status,
      starred: Boolean(item.starred),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateSocialStatusCloud(uid: string, itemId: string, status: SocialStatus): Promise<void> {
  const path = `users/${uid}/socialItems/${itemId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'socialItems', itemId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateSocialStarCloud(uid: string, itemId: string, starred: boolean): Promise<void> {
  const path = `users/${uid}/socialItems/${itemId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'socialItems', itemId), {
      starred,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteSocialItemCloud(uid: string, itemId: string): Promise<void> {
  const path = `users/${uid}/socialItems/${itemId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'socialItems', itemId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// ── Automation Rules ──────────────────────────────────────────────────────

export async function fetchAutomationRules(uid: string): Promise<AutomationRule[]> {
  const path = `users/${uid}/automationRules`;
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(40));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const x = d.data();
      return {
        id: d.id,
        name: String(x.name || ''),
        triggerType: x.triggerType || 'scene-change',
        triggerValue: String(x.triggerValue || ''),
        actionType: x.actionType || 'set-layout',
        actionValue: String(x.actionValue || ''),
        delaySeconds: Number(x.delaySeconds ?? 0),
        enabled: Boolean(x.enabled),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveAutomationRuleCloud(uid: string, rule: AutomationRule, isNew: boolean): Promise<void> {
  const safeId = rule.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, LIMITS.ID_MAX);
  const path = `users/${uid}/automationRules/${safeId}`;
  const data = {
    name: clamp(rule.name.trim() || 'Rule', LIMITS.RULE_NAME_MAX),
    triggerType: rule.triggerType,
    triggerValue: clamp(rule.triggerValue, LIMITS.RULE_VAL_MAX),
    actionType: rule.actionType,
    actionValue: clamp(rule.actionValue, LIMITS.RULE_VAL_MAX),
    delaySeconds: clampNum(rule.delaySeconds, 0, 600),
    enabled: Boolean(rule.enabled),
  };

  try {
    const ref = doc(db, 'users', uid, 'automationRules', safeId);
    if (isNew) {
      await setDoc(ref, {
        ownerId: uid,
        ...data,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        ...data,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function toggleAutomationRuleCloud(uid: string, ruleId: string, enabled: boolean): Promise<void> {
  const path = `users/${uid}/automationRules/${ruleId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'automationRules', ruleId), {
      enabled,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteAutomationRuleCloud(uid: string, ruleId: string): Promise<void> {
  const path = `users/${uid}/automationRules/${ruleId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'automationRules', ruleId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// ── Cloud Sync Live Room (cross-location signed-in sync via onSnapshot) ──

export interface CloudRoomSnapshot {
  roomCode: string;
  remotePin: string;
  label: string;
  activeCameraId: string;
  activeSceneName: string;
  isLiveVisible: boolean;
  isBlackout: boolean;
  isHoldLogo: boolean;
  activeThemeId: string;
  programTitle: string;
  programBody: string;
  programSubtitle: string;
  programKind: ContentKind;
  secondaryBody: string;
  secondaryLabel: string;
}

export async function upsertCloudRoomState(
  uid: string,
  roomId: string,
  data: CloudRoomSnapshot,
): Promise<void> {
  const safeId = roomId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, LIMITS.ID_MAX);
  const path = `users/${uid}/rooms/${safeId}`;
  const cleanCode = data.roomCode.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16) || 'MAIN01';
  const cleanPin = data.remotePin.replace(/[^0-9]/g, '').slice(0, 12) || '2026';

  const validKinds: ContentKind[] = ['verse', 'point', 'quote', 'lower-third', 'social', 'announcement', 'empty'];
  const programKind = validKinds.includes(data.programKind) ? data.programKind : 'empty';

  try {
    const ref = doc(db, 'users', uid, 'rooms', safeId);
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        ownerId: uid,
        roomCode: cleanCode.length >= 4 ? cleanCode : 'MAIN01',
        remotePin: cleanPin.length >= 4 ? cleanPin : '2026',
        label: clamp(data.label || 'Main Sanctuary', 80),
        activeCameraId: clamp(data.activeCameraId, 64),
        activeSceneName: clamp(data.activeSceneName, LIMITS.SCENE_MAX),
        isLiveVisible: Boolean(data.isLiveVisible),
        isBlackout: Boolean(data.isBlackout),
        isHoldLogo: Boolean(data.isHoldLogo),
        activeThemeId: clamp(data.activeThemeId, 80),
        programTitle: clamp(data.programTitle, LIMITS.CUE_TITLE_MAX),
        programBody: clamp(data.programBody, LIMITS.CUE_BODY_MAX),
        programSubtitle: clamp(data.programSubtitle, LIMITS.CUE_SUBTITLE_MAX),
        programKind,
        secondaryBody: clamp(data.secondaryBody, LIMITS.CUE_BODY_MAX),
        secondaryLabel: clamp(data.secondaryLabel, 64),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        activeCameraId: clamp(data.activeCameraId, 64),
        activeSceneName: clamp(data.activeSceneName, LIMITS.SCENE_MAX),
        isLiveVisible: Boolean(data.isLiveVisible),
        isBlackout: Boolean(data.isBlackout),
        isHoldLogo: Boolean(data.isHoldLogo),
        activeThemeId: clamp(data.activeThemeId, 80),
        programTitle: clamp(data.programTitle, LIMITS.CUE_TITLE_MAX),
        programBody: clamp(data.programBody, LIMITS.CUE_BODY_MAX),
        programSubtitle: clamp(data.programSubtitle, LIMITS.CUE_SUBTITLE_MAX),
        programKind,
        secondaryBody: clamp(data.secondaryBody, LIMITS.CUE_BODY_MAX),
        secondaryLabel: clamp(data.secondaryLabel, 64),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function updateCloudRoomPin(uid: string, roomId: string, label: string, remotePin: string): Promise<void> {
  const path = `users/${uid}/rooms/${roomId}`;
  const cleanPin = remotePin.replace(/[^0-9]/g, '').slice(0, 12);
  if (cleanPin.length < 4) return;
  try {
    await updateDoc(doc(db, 'users', uid, 'rooms', roomId), {
      label: clamp(label, 80),
      remotePin: cleanPin,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export function subscribeCloudRoom(
  uid: string,
  roomId: string,
  onChange: (snap: CloudRoomSnapshot) => void,
): Unsubscribe {
  const path = `users/${uid}/rooms/${roomId}`;
  const ref = doc(db, 'users', uid, 'rooms', roomId);
  return onSnapshot(
    ref,
    (snapshot) => {
      if (!snapshot.exists()) return;
      const x = snapshot.data();
      onChange({
        roomCode: String(x.roomCode || 'MAIN01'),
        remotePin: String(x.remotePin || '2026'),
        label: String(x.label || 'Main Sanctuary'),
        activeCameraId: String(x.activeCameraId || 'cam-1'),
        activeSceneName: String(x.activeSceneName || ''),
        isLiveVisible: Boolean(x.isLiveVisible),
        isBlackout: Boolean(x.isBlackout),
        isHoldLogo: Boolean(x.isHoldLogo),
        activeThemeId: String(x.activeThemeId || 'preset-sanctuary-serif'),
        programTitle: String(x.programTitle || ''),
        programBody: String(x.programBody || ''),
        programSubtitle: String(x.programSubtitle || ''),
        programKind: (x.programKind || 'empty') as ContentKind,
        secondaryBody: String(x.secondaryBody || ''),
        secondaryLabel: String(x.secondaryLabel || ''),
      });
    },
    (error) => {
      if (isFirestoreOfflineError(error)) {
        console.warn('Cloud room live sync paused while offline; waiting to reconnect.');
        return;
      }
      handleFirestoreError(error, OperationType.GET, path);
    },
  );
}
