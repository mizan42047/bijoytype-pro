/**
 * BijoyType Pro — Ultra-Simple 2-Second Student Accounts & Magic Sync Link Engine
 * Zero backend, zero API keys, zero OAuth Console setup!
 *
 * Features:
 *  - Instant Login with just Student Name + Roll/Batch (multi-student profiles on shared lab PCs)
 *  - 1-Click Magic Sync Link (#sync=...) & Short Code to carry progress to home/other PCs via WhatsApp/Drive/Bookmark
 *  - Smart Merge (always keeps highest stars, best WPM, best accuracy, max XP)
 *  - Teacher Class Report + 1-Click Excel CSV Export
 */
(function (global) {
  'use strict';

  const PROFILES_KEY = 'bijoytype_students_v2';
  const ACTIVE_ID_KEY = 'bijoytype_active_student_v2';
  const LEGACY_KEYS = ['bijoytype_pro_guest_v1', 'bijoytype_pro_v1'];

  function defaultProgress() {
    return {
      xp: 0,
      completed: {}, // lessonId -> { stars, bestWpm, bestAcc }
      mode: 'classic',
      sound: true,
      theme: 'light',
      showHands: true,
    };
  }

  function makeId(name, roll) {
    const cleanName = (name || '').trim().toLowerCase().replace(/\s+/g, '_');
    const cleanRoll = (roll || '').trim().toLowerCase().replace(/\s+/g, '_');
    return `stu_${cleanName}_${cleanRoll || '0'}`;
  }

  function mergeProgress(a, b) {
    const base = { ...defaultProgress(), ...(a || {}) };
    const inc = b?.progress || b;
    if (!inc || typeof inc !== 'object') return base;

    const mergedCompleted = { ...(base.completed || {}) };
    for (const [lid, rec] of Object.entries(inc.completed || {})) {
      const cur = mergedCompleted[lid];
      if (!cur) {
        mergedCompleted[lid] = { ...rec };
      } else {
        mergedCompleted[lid] = {
          stars: Math.max(cur.stars || 0, rec.stars || 0),
          bestWpm: Math.max(cur.bestWpm || 0, rec.bestWpm || 0),
          bestAcc: Math.max(cur.bestAcc || 0, rec.bestAcc || 0),
        };
      }
    }

    return {
      ...base,
      mode: inc.mode || base.mode || 'classic',
      theme: inc.theme || base.theme || 'light',
      sound: inc.sound !== undefined ? inc.sound : base.sound,
      showHands: inc.showHands !== undefined ? inc.showHands : base.showHands,
      xp: Math.max(base.xp || 0, inc.xp || 0),
      completed: mergedCompleted,
    };
  }

  // UTF-8 safe Base64URL helpers (supports Bangla student names cleanly!)
  function toBase64Url(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function fromBase64Url(b64url) {
    let b64 = b64url.trim().replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  class StudentAccountManager {
    constructor(lessons) {
      this.lessons = lessons || [];
      this.idByNum = new Map(this.lessons.map((l) => [l.number, l.id]));
      this.numById = new Map(this.lessons.map((l) => [l.id, l.number]));
      this.profiles = this.loadAllProfiles();
      this.activeId = this.loadActiveId();
    }

    loadAllProfiles() {
      try {
        const raw = localStorage.getItem(PROFILES_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === 'object') return parsed;
        }
      } catch (_) {}

      // One-time migration from earlier single-user progress if present
      let migrated = null;
      for (const k of LEGACY_KEYS) {
        try {
          const raw = localStorage.getItem(k);
          if (raw) {
            migrated = JSON.parse(raw);
            break;
          }
        } catch (_) {}
      }

      const guest = {
        id: 'guest',
        name: 'Guest',
        roll: '',
        isGuest: true,
        updatedAt: new Date().toISOString(),
        progress: migrated ? mergeProgress(defaultProgress(), migrated) : defaultProgress(),
      };
      return { guest };
    }

    loadActiveId() {
      try {
        const id = localStorage.getItem(ACTIVE_ID_KEY);
        if (id && this.profiles[id]) return id;
      } catch (_) {}
      return 'guest';
    }

    persist() {
      try {
        localStorage.setItem(PROFILES_KEY, JSON.stringify(this.profiles));
        localStorage.setItem(ACTIVE_ID_KEY, this.activeId);
      } catch (_) {}
    }

    getActiveProfile() {
      if (!this.profiles[this.activeId]) {
        if (!this.profiles.guest) {
          this.profiles.guest = {
            id: 'guest',
            name: 'Guest',
            roll: '',
            isGuest: true,
            updatedAt: new Date().toISOString(),
            progress: defaultProgress(),
          };
        }
        this.activeId = 'guest';
      }
      return this.profiles[this.activeId];
    }

    getAllStudents() {
      return Object.values(this.profiles)
        .filter((p) => !p.isGuest)
        .sort((a, b) => (b.progress?.xp || 0) - (a.progress?.xp || 0));
    }

    /**
     * Login or create a student profile in 1 step (just Name + optional Roll/Batch).
     * If currently on Guest with completed lessons, optionally brings those lessons into the new profile!
     */
    loginStudent(name, roll = '') {
      const cleanName = (name || '').trim();
      const cleanRoll = (roll || '').trim();
      if (!cleanName) throw new Error('EMPTY_NAME');

      const id = makeId(cleanName, cleanRoll);
      const guestProg = this.activeId === 'guest' ? this.profiles.guest?.progress : null;
      const guestHasLessons = guestProg && Object.keys(guestProg.completed || {}).length > 0;

      if (!this.profiles[id]) {
        this.profiles[id] = {
          id,
          name: cleanName,
          roll: cleanRoll,
          isGuest: false,
          updatedAt: new Date().toISOString(),
          progress: guestHasLessons ? mergeProgress(defaultProgress(), guestProg) : defaultProgress(),
        };
        // Clear guest progress after carrying it into the newly logged-in student profile
        if (guestHasLessons && this.profiles.guest) {
          this.profiles.guest.progress = defaultProgress();
        }
      } else {
        this.profiles[id].name = cleanName;
        this.profiles[id].roll = cleanRoll;
        this.profiles[id].updatedAt = new Date().toISOString();
      }

      this.activeId = id;
      this.persist();
      return this.profiles[id];
    }

    switchProfile(id) {
      if (!this.profiles[id]) return null;
      this.activeId = id;
      this.persist();
      return this.profiles[id];
    }

    logoutToGuest() {
      if (!this.profiles.guest) {
        this.profiles.guest = {
          id: 'guest',
          name: 'Guest',
          roll: '',
          isGuest: true,
          updatedAt: new Date().toISOString(),
          progress: defaultProgress(),
        };
      }
      this.activeId = 'guest';
      this.persist();
      return this.profiles.guest;
    }

    deleteProfile(id) {
      if (id === 'guest' || !this.profiles[id]) return false;
      delete this.profiles[id];
      if (this.activeId === id) this.activeId = 'guest';
      this.persist();
      return true;
    }

    saveActiveProgress(progress) {
      const prof = this.getActiveProfile();
      prof.progress = progress;
      prof.updatedAt = new Date().toISOString();
      this.persist();
    }

    /**
     * Generates a compact, URL-safe Sync Code AND full Magic Sync Link (#sync=...)
     * that works across any PC/phone without any server or database!
     */
    generateSyncData(profile = this.getActiveProfile()) {
      const compactCompleted = {};
      for (const [lid, rec] of Object.entries(profile.progress?.completed || {})) {
        const num = this.numById.get(lid);
        if (num !== undefined) {
          compactCompleted[num] = [rec.stars || 1, rec.bestWpm || 0, rec.bestAcc || 0];
        }
      }
      const payload = {
        v: 1,
        n: profile.isGuest ? 'Student' : profile.name,
        r: profile.roll || '',
        x: profile.progress?.xp || 0,
        c: compactCompleted,
      };
      const code = toBase64Url(JSON.stringify(payload));
      const baseUrl = window.location.href.split('#')[0];
      const link = `${baseUrl}#sync=${code}`;
      return { code, link };
    }

    /**
     * Imports a Magic Sync Link OR raw Sync Code, creates/merges the student profile,
     * and signs them in automatically!
     */
    importFromSyncInput(rawInput) {
      let token = (rawInput || '').trim();
      if (!token) throw new Error('EMPTY_CODE');
      const hashIdx = token.indexOf('#sync=');
      if (hashIdx !== -1) token = token.slice(hashIdx + 6);
      else if (token.startsWith('sync=')) token = token.slice(5);

      const parsed = JSON.parse(fromBase64Url(token));
      if (!parsed || typeof parsed !== 'object' || !parsed.n) {
        throw new Error('INVALID_CODE');
      }

      const restoredCompleted = {};
      for (const [numStr, arr] of Object.entries(parsed.c || {})) {
        const lid = this.idByNum.get(Number(numStr));
        if (lid && Array.isArray(arr)) {
          restoredCompleted[lid] = {
            stars: Number(arr[0]) || 1,
            bestWpm: Number(arr[1]) || 0,
            bestAcc: Number(arr[2]) || 0,
          };
        }
      }

      const incomingProg = {
        xp: Number(parsed.x) || 0,
        completed: restoredCompleted,
      };

      const id = makeId(parsed.n, parsed.r || '');
      if (this.profiles[id]) {
        this.profiles[id].name = parsed.n;
        this.profiles[id].roll = parsed.r || '';
        this.profiles[id].progress = mergeProgress(this.profiles[id].progress, incomingProg);
        this.profiles[id].updatedAt = new Date().toISOString();
      } else {
        this.profiles[id] = {
          id,
          name: parsed.n,
          roll: parsed.r || '',
          isGuest: false,
          updatedAt: new Date().toISOString(),
          progress: mergeProgress(defaultProgress(), incomingProg),
        };
      }

      this.activeId = id;
      this.persist();
      return this.profiles[id];
    }

    /**
     * Checks window.location.hash for #sync=... on page load.
     */
    checkUrlSyncHash() {
      const hash = window.location.hash || '';
      if (!hash.startsWith('#sync=')) return null;
      try {
        const prof = this.importFromSyncInput(hash);
        // Clean URL hash nicely so refreshing won't re-trigger toast
        if (window.history && window.history.replaceState) {
          window.history.replaceState(null, '', window.location.pathname + window.location.search);
        }
        return prof;
      } catch (_) {
        return null;
      }
    }

    /**
     * Build UTF-8 BOM Excel-compatible CSV of all students on this computer.
     */
    buildTeacherCSV() {
      const rows = [['Name', 'Roll/Batch', 'Completed Lessons', 'Total Stars', 'Best WPM', 'Avg Accuracy (%)', 'Total XP', 'Last Active']];
      const students = this.getAllStudents();
      for (const s of students) {
        const comp = Object.values(s.progress?.completed || {});
        const done = comp.length;
        const stars = comp.reduce((acc, r) => acc + (r.stars || 0), 0);
        const bestWpm = comp.reduce((m, r) => Math.max(m, r.bestWpm || 0), 0);
        const avgAcc = done ? Math.round(comp.reduce((acc, r) => acc + (r.bestAcc || 0), 0) / done) : 0;
        const date = s.updatedAt ? new Date(s.updatedAt).toLocaleDateString() : '';
        rows.push([s.name, s.roll || '-', `${done}/${this.lessons.length}`, stars, bestWpm, avgAcc, s.progress?.xp || 0, date]);
      }
      const csvBody = rows
        .map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
        .join('\r\n');
      return '\uFEFF' + csvBody; // UTF-8 BOM so Microsoft Excel displays Bangla names cleanly!
    }
  }

  global.BijoyStudentAuth = {
    StudentAccountManager,
    mergeProgress,
    defaultProgress,
  };
})(typeof window !== 'undefined' ? window : globalThis);
