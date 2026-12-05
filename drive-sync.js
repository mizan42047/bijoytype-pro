/**
 * BijoyType Pro — Google Sign-In + Google Drive (appDataFolder) Zero-Database Sync
 *
 * Uses Google Identity Services (GIS) OAuth2 Token Client + Google Drive API v3.
 * Scope: https://www.googleapis.com/auth/drive.appdata (Non-sensitive!)
 *  - Only accesses this app's hidden private folder inside the student's own Google Drive.
 *  - Cannot read, see, or modify any of the student's personal Drive files.
 *  - Zero backend server & zero database required!
 */
(function (global) {
  'use strict';

  // 👉 TEACHER CONFIG: Paste your Google Cloud OAuth 2.0 Web Client ID below once
  // so every lab computer automatically has Google Sign-In enabled!
  // Example: '1234567890-abcdefg.apps.googleusercontent.com'
  const DEFAULT_GOOGLE_CLIENT_ID = '';

  const CLIENT_ID_STORAGE_KEY = 'bijoytype_google_client_id';
  const DRIVE_FILE_NAME = 'bijoytype-progress.json';
  const SCOPES = 'openid profile email https://www.googleapis.com/auth/drive.appdata';

  class DriveSyncManager {
    constructor() {
      this.accessToken = null;
      this.tokenExpiresAt = 0;
      this.user = null; // { id, name, email, picture }
      this.driveFileId = null;
      this.status = 'signed_out'; // signed_out | signing_in | syncing | synced | offline | error
      this.lastSyncedAt = null;
      this.listeners = new Set();
      this.tokenClient = null;
      this.activeClientId = null;
    }

    onChange(fn) {
      this.listeners.add(fn);
      return () => this.listeners.delete(fn);
    }

    emit() {
      const snapshot = {
        status: this.status,
        user: this.user,
        lastSyncedAt: this.lastSyncedAt,
        hasClientId: Boolean(this.getClientId()),
        isSignedIn: Boolean(this.user && this.accessToken),
      };
      this.listeners.forEach((fn) => fn(snapshot));
    }

    setStatus(status) {
      this.status = status;
      this.emit();
    }

    getClientId() {
      if (DEFAULT_GOOGLE_CLIENT_ID && DEFAULT_GOOGLE_CLIENT_ID.trim()) {
        return DEFAULT_GOOGLE_CLIENT_ID.trim();
      }
      try {
        return (localStorage.getItem(CLIENT_ID_STORAGE_KEY) || '').trim();
      } catch (_) {
        return '';
      }
    }

    setClientId(id) {
      const clean = (id || '').trim();
      try {
        if (clean) localStorage.setItem(CLIENT_ID_STORAGE_KEY, clean);
        else localStorage.removeItem(CLIENT_ID_STORAGE_KEY);
      } catch (_) {}
      this.tokenClient = null;
      this.activeClientId = null;
      this.emit();
    }

    isFileProtocol() {
      return window.location.protocol === 'file:';
    }

    isGISReady() {
      return Boolean(window.google && window.google.accounts && window.google.accounts.oauth2);
    }

    /**
     * Trigger Google Sign-In popup and request Drive appDataFolder permission.
     * Resolves with { user, remoteProgress } once authenticated & Drive file loaded.
     */
    signIn(promptMode = 'select_account') {
      return new Promise((resolve, reject) => {
        if (this.isFileProtocol()) {
          reject(new Error('FILE_PROTOCOL'));
          return;
        }
        const clientId = this.getClientId();
        if (!clientId) {
          reject(new Error('MISSING_CLIENT_ID'));
          return;
        }
        if (!this.isGISReady()) {
          reject(new Error('GIS_NOT_LOADED'));
          return;
        }

        this.setStatus('signing_in');

        const callback = async (resp) => {
          if (resp.error) {
            this.setStatus(this.user ? 'error' : 'signed_out');
            reject(new Error(resp.error_description || resp.error));
            return;
          }
          this.accessToken = resp.access_token;
          const ttlSec = Number(resp.expires_in || 3500);
          this.tokenExpiresAt = Date.now() + (ttlSec - 60) * 1000;

          try {
            this.setStatus('syncing');
            this.user = await this.fetchUserProfile();
            const remoteProgress = await this.loadFromDrive();
            this.lastSyncedAt = new Date();
            this.setStatus('synced');
            resolve({ user: this.user, remoteProgress });
          } catch (err) {
            this.setStatus('error');
            reject(err);
          }
        };

        // Recreate client if clientId changed
        if (!this.tokenClient || this.activeClientId !== clientId) {
          this.tokenClient = window.google.accounts.oauth2.initTokenClient({
            client_id: clientId,
            scope: SCOPES,
            callback,
          });
          this.activeClientId = clientId;
        } else {
          this.tokenClient.callback = callback;
        }

        this.tokenClient.requestAccessToken({ prompt: promptMode });
      });
    }

    signOut() {
      const token = this.accessToken;
      this.accessToken = null;
      this.tokenExpiresAt = 0;
      this.user = null;
      this.driveFileId = null;
      this.lastSyncedAt = null;
      this.setStatus('signed_out');

      if (token && window.google?.accounts?.oauth2?.revoke) {
        try {
          window.google.accounts.oauth2.revoke(token, () => {});
        } catch (_) {}
      }
    }

    isTokenValid() {
      return Boolean(this.accessToken && Date.now() < this.tokenExpiresAt);
    }

    async fetchUserProfile() {
      const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: { Authorization: `Bearer ${this.accessToken}` },
      });
      if (!res.ok) throw new Error('USERINFO_FAILED');
      const data = await res.json();
      return {
        id: data.sub,
        name: data.name || data.email,
        email: data.email,
        picture: data.picture || '',
      };
    }

    async findDriveFileId() {
      const q = encodeURIComponent(`name='${DRIVE_FILE_NAME}' and trashed=false`);
      const url = `https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&q=${q}&fields=files(id,name,modifiedTime)&pageSize=1`;
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${this.accessToken}` },
      });
      if (res.status === 401) throw new Error('TOKEN_EXPIRED');
      if (!res.ok) throw new Error(`DRIVE_LIST_${res.status}`);
      const data = await res.json();
      return data.files && data.files.length ? data.files[0].id : null;
    }

    async loadFromDrive() {
      this.driveFileId = await this.findDriveFileId();
      if (!this.driveFileId) return null;

      const res = await fetch(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(this.driveFileId)}?alt=media`,
        { headers: { Authorization: `Bearer ${this.accessToken}` } }
      );
      if (res.status === 401) throw new Error('TOKEN_EXPIRED');
      if (!res.ok) throw new Error(`DRIVE_GET_${res.status}`);
      try {
        return await res.json();
      } catch (_) {
        return null;
      }
    }

    async saveToDrive(progressData) {
      if (!this.user) return false;
      if (!this.isTokenValid()) {
        this.setStatus('error');
        throw new Error('TOKEN_EXPIRED');
      }

      this.setStatus('syncing');
      const payload = JSON.stringify({
        schemaVersion: 1,
        updatedAt: new Date().toISOString(),
        student: { name: this.user.name, email: this.user.email },
        progress: progressData,
      });

      try {
        if (!this.driveFileId) {
          this.driveFileId = await this.findDriveFileId();
        }

        if (this.driveFileId) {
          // Update existing file in appDataFolder
          const res = await fetch(
            `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(this.driveFileId)}?uploadType=media`,
            {
              method: 'PATCH',
              headers: {
                Authorization: `Bearer ${this.accessToken}`,
                'Content-Type': 'application/json; charset=UTF-8',
              },
              body: payload,
            }
          );
          if (res.status === 401) throw new Error('TOKEN_EXPIRED');
          if (!res.ok) throw new Error(`DRIVE_PATCH_${res.status}`);
        } else {
          // Create new file inside hidden appDataFolder using multipart/related
          const boundary = 'bijoytype_boundary_' + Date.now();
          const metadata = {
            name: DRIVE_FILE_NAME,
            parents: ['appDataFolder'],
            mimeType: 'application/json',
          };
          const body =
            `--${boundary}\r\n` +
            `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
            `${JSON.stringify(metadata)}\r\n` +
            `--${boundary}\r\n` +
            `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
            `${payload}\r\n` +
            `--${boundary}--`;

          const res = await fetch(
            'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id',
            {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${this.accessToken}`,
                'Content-Type': `multipart/related; boundary=${boundary}`,
              },
              body,
            }
          );
          if (res.status === 401) throw new Error('TOKEN_EXPIRED');
          if (!res.ok) throw new Error(`DRIVE_POST_${res.status}`);
          const created = await res.json();
          this.driveFileId = created.id;
        }

        this.lastSyncedAt = new Date();
        this.setStatus('synced');
        return true;
      } catch (err) {
        this.setStatus('error');
        throw err;
      }
    }
  }

  /**
   * Smart merge between local progress and Drive progress:
   * Keeps the highest stars, best WPM, best accuracy for every lesson, and max XP.
   */
  function mergeProgress(localProg, remoteWrapper) {
    const remoteProg = remoteWrapper?.progress || remoteWrapper;
    if (!remoteProg || typeof remoteProg !== 'object') return localProg;

    const mergedCompleted = { ...(localProg.completed || {}) };
    const remoteCompleted = remoteProg.completed || {};
    for (const [lessonId, rec] of Object.entries(remoteCompleted)) {
      const cur = mergedCompleted[lessonId];
      if (!cur) {
        mergedCompleted[lessonId] = { ...rec };
      } else {
        mergedCompleted[lessonId] = {
          stars: Math.max(cur.stars || 0, rec.stars || 0),
          bestWpm: Math.max(cur.bestWpm || 0, rec.bestWpm || 0),
          bestAcc: Math.max(cur.bestAcc || 0, rec.bestAcc || 0),
        };
      }
    }

    return {
      ...localProg,
      mode: remoteProg.mode || localProg.mode || 'classic',
      theme: remoteProg.theme || localProg.theme || 'light',
      sound: remoteProg.sound !== undefined ? remoteProg.sound : localProg.sound,
      showHands: remoteProg.showHands !== undefined ? remoteProg.showHands : localProg.showHands,
      xp: Math.max(localProg.xp || 0, remoteProg.xp || 0),
      completed: mergedCompleted,
    };
  }

  global.BijoyDriveSync = {
    DriveSyncManager,
    mergeProgress,
  };
})(typeof window !== 'undefined' ? window : globalThis);
