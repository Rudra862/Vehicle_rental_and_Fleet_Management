'use strict';

/* =====================================================================
   DriveEase – api-service.js
   Unified REST API Layer demonstrating:
   1. XMLHttpRequest (Classic AJAX Model)
   2. Fetch API (Modern Promise / async-await with AbortController)
   3. Third-Party Library (Axios) + Response/Error Interception
   4. JSON Server integration (http://localhost:3001/<resource>)
      with graceful fallback to local ./db.json when JSON Server is offline.
   ===================================================================== */

(() => {
    const JSON_SERVER_BASE = 'http://localhost:3001';
    const LOCAL_DB_URL = './db.json';

    const { ApiError } = window.DriveEase || {};

    function makeApiError(message, status, endpoint) {
        if (ApiError) return new ApiError(message, status, endpoint);
        const err = new Error(message);
        err.status = status;
        err.endpoint = endpoint;
        return err;
    }

    let localDbCache = null;

    /* ── 1. XMLHttpRequest (XHR) Implementation ── */
    function xhrRequest(method, url, payload = null, timeoutMs = 2500) {
        return new Promise((resolve, reject) => {
            try {
                const xhr = new XMLHttpRequest();
                xhr.open(method, url, true);
                xhr.timeout = timeoutMs;
                xhr.setRequestHeader('Accept', 'application/json');
                if (payload) {
                    xhr.setRequestHeader('Content-Type', 'application/json');
                }

                xhr.onreadystatechange = function () {
                    if (xhr.readyState !== 4) return;
                    if (xhr.status >= 200 && xhr.status < 300) {
                        try {
                            const data = xhr.responseText ? JSON.parse(xhr.responseText) : null;
                            resolve(data);
                        } catch (parseErr) {
                            reject(makeApiError('Invalid JSON response from XHR', xhr.status, url));
                        }
                    } else {
                        reject(makeApiError(`XHR failed with status ${xhr.status}`, xhr.status, url));
                    }
                };

                xhr.onerror = () => reject(makeApiError('Network error during XHR request', 0, url));
                xhr.ontimeout = () => reject(makeApiError('XHR request timed out', 408, url));
                xhr.send(payload ? JSON.stringify(payload) : null);
            } catch (err) {
                reject(err);
            }
        });
    }

    /* ── Helper: Load ./db.json using XMLHttpRequest as seamless local fallback ── */
    async function loadLocalDb() {
        if (localDbCache) return localDbCache;
        try {
            localDbCache = await xhrRequest('GET', LOCAL_DB_URL, null, 2500);
            return localDbCache;
        } catch (err) {
            console.warn('[DriveEaseAPI] Could not read ./db.json via XHR:', err.message);
            return {};
        }
    }

    /* ── 2. Fetch API Implementation (with JSON Server + Fallback) ── */
    async function fetchGet(resource) {
        const endpoint = `${JSON_SERVER_BASE}/${resource}`;
        const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const timer = controller ? setTimeout(() => controller.abort(), 1200) : null;

        try {
            const response = await fetch(endpoint, {
                method: 'GET',
                headers: { 'Accept': 'application/json' },
                signal: controller ? controller.signal : undefined
            });
            if (!response.ok) {
                throw makeApiError(`HTTP ${response.status} from JSON Server`, response.status, endpoint);
            }
            return await response.json();
        } catch (err) {
            // JSON Server not running -> load corresponding collection from ./db.json via XHR
            const db = await loadLocalDb();
            if (db && Array.isArray(db[resource])) {
                return db[resource];
            }
            return [];
        } finally {
            if (timer) clearTimeout(timer);
        }
    }

    async function fetchPost(resource, body) {
        const endpoint = `${JSON_SERVER_BASE}/${resource}`;
        try {
            const response = await fetch(endpoint, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
                body: JSON.stringify(body)
            });
            if (!response.ok) {
                throw makeApiError(`POST failed (${response.status})`, response.status, endpoint);
            }
            return await response.json();
        } catch (err) {
            // Offline/static mode: echo saved object gracefully
            return { ...body, _syncedLocally: true };
        }
    }

    /* ── 3. Third-Party HTTP Library (Axios) Implementation ── */
    async function axiosGet(resource) {
        const endpoint = `${JSON_SERVER_BASE}/${resource}`;
        if (typeof window.axios !== 'undefined') {
            try {
                const res = await window.axios.get(endpoint, { timeout: 1200 });
                return res.data;
            } catch (err) {
                const db = await loadLocalDb();
                return (db && Array.isArray(db[resource])) ? db[resource] : [];
            }
        }
        return fetchGet(resource);
    }

    async function axiosPost(resource, body) {
        const endpoint = `${JSON_SERVER_BASE}/${resource}`;
        if (typeof window.axios !== 'undefined') {
            try {
                const res = await window.axios.post(endpoint, body, { timeout: 1500 });
                return res.data;
            } catch (err) {
                return { ...body, _syncedLocally: true };
            }
        }
        return fetchPost(resource, body);
    }

    window.DriveEaseAPI = {
        JSON_SERVER_BASE,
        xhrRequest,
        fetchGet,
        fetchPost,
        axiosGet,
        axiosPost,
        loadLocalDb
    };
})();
