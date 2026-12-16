(() => {
  "use strict";

  const config = window.MA_MAISON_CONFIG || {};
  const baseUrl = String(config.supabaseUrl || "").replace(/\/+$/, "");
  const anonKey = String(config.supabaseAnonKey || "");
  let session = loadSession();

  function isConfigured() {
    return /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(baseUrl)
      && !baseUrl.includes("YOUR_PROJECT_REF")
      && anonKey.length > 20
      && !anonKey.includes("YOUR_SUPABASE");
  }

  function loadSession() {
    try {
      return JSON.parse(localStorage.getItem("ma-maison-session")) || null;
    } catch {
      return null;
    }
  }

  function storeSession(value) {
    session = value;
    try {
      if (value) localStorage.setItem("ma-maison-session", JSON.stringify(value));
      else localStorage.removeItem("ma-maison-session");
    } catch {
      throw new Error("Impossible de mémoriser la session sur cet appareil.");
    }
  }

  function messageFor(response, data) {
    return data?.msg || data?.message || data?.error_description
      || data?.details || `La requête a échoué (${response.status}).`;
  }

  async function send(path, options = {}, retry = true) {
    if (!isConfigured()) throw new Error("La connexion à la base de données n’est pas encore configurée.");
    const headers = {
      apikey: anonKey,
      Authorization: `Bearer ${session?.access_token || anonKey}`,
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(options.headers || {})
    };
    const response = await fetch(`${baseUrl}${path}`, {
      method: options.method || "GET",
      headers,
      body: options.body ? JSON.stringify(options.body) : undefined
    });
    const data = response.status === 204 ? null : await response.json().catch(() => null);
    if (response.status === 401 && session?.refresh_token && retry) {
      await refreshSession();
      return send(path, options, false);
    }
    if (!response.ok) throw new Error(messageFor(response, data));
    return data;
  }

  async function refreshSession() {
    const refreshToken = session?.refresh_token;
    if (!refreshToken) {
      storeSession(null);
      throw new Error("Votre session a expiré. Veuillez vous reconnecter.");
    }
    const response = await fetch(`${baseUrl}/auth/v1/token?grant_type=refresh_token`, {
      method: "POST",
      headers: { apikey: anonKey, "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: refreshToken })
    });
    const data = await response.json().catch(() => null);
    if (!response.ok || !data?.access_token) {
      storeSession(null);
      throw new Error("Votre session a expiré. Veuillez vous reconnecter.");
    }
    storeSession(data);
  }

  async function authenticate(path, credentials) {
    const response = await fetch(`${baseUrl}/auth/v1/${path}`, {
      method: "POST",
      headers: { apikey: anonKey, "Content-Type": "application/json" },
      body: JSON.stringify(credentials)
    });
    const data = await response.json().catch(() => null);
    if (!response.ok) throw new Error(messageFor(response, data));
    if (data?.access_token) storeSession(data);
    return data;
  }

  async function verifyEmailLink() {
    const url = new URL(window.location.href);
    const tokenHash = url.searchParams.get("token_hash");
    const type = url.searchParams.get("type");
    const fragment = new URLSearchParams(url.hash.replace(/^#/, ""));
    if (fragment.get("error_description")) throw new Error(fragment.get("error_description"));
    const accessToken = fragment.get("access_token");
    const refreshToken = fragment.get("refresh_token");
    const fragmentType = fragment.get("type") || "";
    if (accessToken && refreshToken) {
      const response = await fetch(`${baseUrl}/auth/v1/user`, {
        headers: { apikey: anonKey, Authorization: `Bearer ${accessToken}` }
      });
      const user = await response.json().catch(() => null);
      if (!response.ok) throw new Error(messageFor(response, user));
      storeSession({
        access_token: accessToken,
        refresh_token: refreshToken,
        expires_in: Number(fragment.get("expires_in") || 3600),
        token_type: fragment.get("token_type") || "bearer",
        user
      });
      url.hash = "";
      window.history.replaceState({}, "", url);
      return fragmentType === "recovery" ? "recovery" : true;
    }
    if (!tokenHash || (type !== "signup" && type !== "recovery")) return false;
    await authenticate("verify", { token_hash: tokenHash, type });
    url.searchParams.delete("token_hash");
    url.searchParams.delete("type");
    window.history.replaceState({}, "", url);
    return type === "recovery" ? "recovery" : true;
  }

  window.MaMaisonBackend = {
    isConfigured,
    session: () => session,
    signUp: (email, password) => authenticate("signup", {
      email,
      password,
      options: { emailRedirectTo: `${window.location.origin}${window.location.pathname}` }
    }),
    signIn: (email, password) => authenticate("token?grant_type=password", { email, password }),
    async resetPasswordForEmail(email) {
      if (!isConfigured()) throw new Error("La connexion à la base de données n’est pas encore configurée.");
      const redirectTo = `${window.location.origin}${window.location.pathname}`;
      const response = await fetch(`${baseUrl}/auth/v1/recover?redirect_to=${encodeURIComponent(redirectTo)}`, {
        method: "POST",
        headers: { apikey: anonKey, "Content-Type": "application/json" },
        body: JSON.stringify({ email })
      });
      const data = response.status === 204 ? null : await response.json().catch(() => null);
      if (!response.ok) throw new Error(messageFor(response, data));
      return true;
    },
    updatePassword: password => send("/auth/v1/user", {
      method: "PUT",
      body: { password }
    }),
    verifyEmailLink,
    async signOut() {
      try {
        if (session?.access_token) await send("/auth/v1/logout", { method: "POST" });
      } finally {
        storeSession(null);
      }
    },
    getListings: () => send("/rest/v1/listings?select=*&is_available=eq.true&order=created_at.desc"),
    getMyListings: () => send(`/rest/v1/listings?select=*&owner_id=eq.${encodeURIComponent(session.user.id)}&order=created_at.desc`),
    getProfile: () => send(`/rest/v1/profiles?select=name,phone,avatar_url&id=eq.${encodeURIComponent(session.user.id)}&limit=1`),
    async getPublicProfiles(ids) {
      const unique = [...new Set((ids || []).filter(Boolean))];
      if (!unique.length) return [];
      const filter = unique.map(id => encodeURIComponent(id)).join(",");
      return send(`/rest/v1/profiles?select=id,name,avatar_url&id=in.(${filter})`);
    },
    saveProfile: profile => send("/rest/v1/profiles",
      { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=representation" }, body: { ...profile, id: session.user.id, updated_at: new Date().toISOString() } }),
    async uploadProfilePhoto(ownerId, file) {
      if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) throw new Error("Choisis une image JPG, PNG ou WebP.");
      if (file.size > 2 * 1024 * 1024) throw new Error("La photo ne doit pas dépasser 2 Mo.");
      const extension = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
      const path = `${ownerId}/avatar.${extension}`;
      const upload = () => fetch(`${baseUrl}/storage/v1/object/profile-photos/${encodeURI(path)}`, {
        method: "POST",
        headers: {
          apikey: anonKey,
          Authorization: `Bearer ${session?.access_token || anonKey}`,
          "Content-Type": file.type,
          "x-upsert": "true",
          "cache-control": "3600"
        },
        body: file
      });
      let response = await upload();
      if (response.status === 401 && session?.refresh_token) {
        await refreshSession();
        response = await upload();
      }
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(messageFor(response, data));
      return {
        path,
        url: `${baseUrl}/storage/v1/object/public/profile-photos/${encodeURI(path)}`
      };
    },
    createListing: listing => send("/rest/v1/listings", {
      method: "POST", headers: { Prefer: "return=representation" }, body: listing
    }),
    updateListing: (id, listing) => send(
      `/rest/v1/listings?id=eq.${encodeURIComponent(id)}&owner_id=eq.${encodeURIComponent(session.user.id)}`,
      { method: "PATCH", body: listing }
    ),
    async uploadListingMedia(ownerId, listingId, file) {
      const path = `${ownerId}/${listingId}/${crypto.randomUUID()}`;
      const upload = () => fetch(`${baseUrl}/storage/v1/object/listing-media/${path}`, {
        method: "POST",
        headers: {
          apikey: anonKey,
          Authorization: `Bearer ${session?.access_token || anonKey}`,
          "Content-Type": file.type,
          "x-upsert": "false"
        },
        body: file
      });
      let response = await upload();
      if (response.status === 401 && session?.refresh_token) {
        await refreshSession();
        response = await upload();
      }
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(messageFor(response, data));
      return {
        path,
        type: file.type.startsWith("video/") ? "video" : "image",
        url: `${baseUrl}/storage/v1/object/public/listing-media/${path}`
      };
    },
    async deleteListingMedia(paths) {
      if (!paths.length) return;
      return send("/storage/v1/object/listing-media", {
        method: "DELETE", body: { prefixes: paths }
      });
    },
    deleteListing: id => send(`/rest/v1/listings?id=eq.${encodeURIComponent(id)}&owner_id=eq.${encodeURIComponent(session.user.id)}`, { method: "DELETE" }),
    createVisit: visit => send("/rest/v1/visits", {
      method: "POST", headers: { Prefer: "return=minimal" }, body: visit
    }),
    getReceivedVisits: () => send(`/rest/v1/visits?select=id,name,email,visit_date,listing:listings!inner(title,owner_id)&listing.owner_id=eq.${encodeURIComponent(session.user.id)}&order=created_at.desc`),
    getRequests: () => send("/rest/v1/requests?select=*&order=created_at.desc"),
    createRequest: req => send("/rest/v1/requests", {
      method: "POST", headers: { Prefer: "return=representation" }, body: req
    }),
    deleteRequest: id => send(`/rest/v1/requests?id=eq.${encodeURIComponent(id)}&requester_id=eq.${encodeURIComponent(session.user.id)}`, { method: "DELETE" }),
    async checkIsAdmin() {
      if (!session?.user?.id) return false;
      const rows = await send(`/rest/v1/app_admins?select=user_id&user_id=eq.${encodeURIComponent(session.user.id)}&limit=1`);
      return Array.isArray(rows) && rows.length > 0;
    },
    adminGetAllListings: () => send("/rest/v1/listings?select=*&order=created_at.desc"),
    adminUpdateListing: (id, patch) => send(`/rest/v1/listings?id=eq.${encodeURIComponent(id)}`, {
      method: "PATCH", body: patch
    }),
    adminDeleteListing: id => send(`/rest/v1/listings?id=eq.${encodeURIComponent(id)}`, { method: "DELETE" }),
    adminDeleteRequest: id => send(`/rest/v1/requests?id=eq.${encodeURIComponent(id)}`, { method: "DELETE" })
  };
})();
