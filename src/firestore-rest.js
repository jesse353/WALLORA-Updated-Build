const PROJECT_ID = "wallora-9c038";
const TOKEN_URI = "https://oauth2.googleapis.com/token";
const SCOPE = "https://www.googleapis.com/auth/datastore https://www.googleapis.com/auth/devstorage.read_only https://www.googleapis.com/auth/firebase.messaging";

let tokenCache = { value: "", expiresAt: 0 };

function base64url(input) {
  const bytes = typeof input === "string" ? new TextEncoder().encode(input) : input;
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function pemBytes(pem) {
  const body = String(pem || "").replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g, "");
  const binary = atob(body);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function accessToken(env) {
  if (tokenCache.value && Date.now() < tokenCache.expiresAt - 60000) return tokenCache.value;
  let account;
  try { account = JSON.parse(String(env.FIREBASE_SERVICE_ACCOUNT_JSON || "")); }
  catch (_) { throw new Error("Firebase service account secret is missing or invalid."); }
  if (account.project_id !== PROJECT_ID || !account.client_email || !account.private_key) {
    throw new Error("Firebase service account secret does not match WALLORA.");
  }

  const now = Math.floor(Date.now() / 1000);
  const header = base64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = base64url(JSON.stringify({
    iss: account.client_email,
    scope: SCOPE,
    aud: TOKEN_URI,
    iat: now,
    exp: now + 3600
  }));
  const unsigned = header + "." + claims;
  const key = await crypto.subtle.importKey(
    "pkcs8", pemBytes(account.private_key),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]
  );
  const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(unsigned));
  const assertion = unsigned + "." + base64url(new Uint8Array(signature));
  const response = await fetch(TOKEN_URI, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion
    })
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.access_token) throw new Error("Cloudflare could not authenticate with Firebase.");
  tokenCache = { value: data.access_token, expiresAt: Date.now() + Number(data.expires_in || 3600) * 1000 };
  return tokenCache.value;
}

function encodeValue(value) {
  if (value === null || value === undefined) return { nullValue: null };
  if (typeof value === "string") return { stringValue: value };
  if (typeof value === "boolean") return { booleanValue: value };
  if (typeof value === "number") {
    return Number.isInteger(value)
      ? { integerValue: String(value) }
      : { doubleValue: value };
  }
  if (Array.isArray(value)) return { arrayValue: { values: value.map(encodeValue) } };
  if (typeof value === "object" && value.__serverTimestamp) {
    return { timestampValue: new Date().toISOString() };
  }
  if (typeof value === "object" && value.__timestampValue) {
    return { timestampValue: String(value.__timestampValue) };
  }
  if (typeof value === "object") {
    const fields = {};
    for (const [key, item] of Object.entries(value)) fields[key] = encodeValue(item);
    return { mapValue: { fields } };
  }
  return { nullValue: null };
}

function decodeValue(value) {
  if (!value || typeof value !== "object") return null;
  if ("nullValue" in value) return null;
  if ("stringValue" in value) return value.stringValue;
  if ("booleanValue" in value) return value.booleanValue;
  if ("integerValue" in value) return Number(value.integerValue);
  if ("doubleValue" in value) return value.doubleValue;
  if ("timestampValue" in value) return value.timestampValue;
  if ("arrayValue" in value) return (value.arrayValue.values || []).map(decodeValue);
  if ("mapValue" in value) return decodeFields(value.mapValue.fields || {});
  if ("referenceValue" in value) return value.referenceValue;
  return null;
}

function decodeFields(fields) {
  const output = {};
  for (const [key, value] of Object.entries(fields || {})) output[key] = decodeValue(value);
  return output;
}

function encodeFields(fields) {
  const output = {};
  for (const [key, value] of Object.entries(fields || {})) output[key] = encodeValue(value);
  return output;
}

function documentPath(collection, id) {
  const collectionParts = String(collection).split("/");
  if (!collectionParts.length || collectionParts.some(part => !/^[A-Za-z0-9_-]{1,150}$/.test(part)) ||
      !/^[A-Za-z0-9_-]{1,150}$/.test(String(id))) {
    throw new Error("Invalid Firestore document path.");
  }
  return "projects/" + PROJECT_ID + "/databases/(default)/documents/" +
    collectionParts.map(encodeURIComponent).join("/") + "/" + encodeURIComponent(String(id));
}

async function firestoreRequest(env, path, options = {}) {
  const token = await accessToken(env);
  const response = await fetch("https://firestore.googleapis.com/v1/" + path, {
    ...options,
    headers: {
      authorization: "Bearer " + token,
      "content-type": "application/json",
      ...(options.headers || {})
    }
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = data && data.error && data.error.message;
    const error = new Error(message || "Firebase database request failed.");
    error.status = response.status;
    throw error;
  }
  return data;
}

export async function getDocument(env, collection, id) {
  const path = documentPath(collection, id);
  try {
    const data = await firestoreRequest(env, path);
    return { exists: true, name: data.name, updateTime: data.updateTime, data: decodeFields(data.fields) };
  } catch (error) {
    if (error.status === 404) return { exists: false, data: {} };
    throw error;
  }
}

export async function setDocument(env, collection, id, fields, options = {}) {
  const path = documentPath(collection, id);
  const query = new URLSearchParams();
  if (options.merge) {
    for (const key of Object.keys(fields || {})) query.append("updateMask.fieldPaths", key);
  }
  const method = options.create ? "POST" : "PATCH";
  const target = options.create
    ? "projects/" + PROJECT_ID + "/databases/(default)/documents/" + encodeURIComponent(collection) + "?documentId=" + encodeURIComponent(String(id))
    : path;
  return firestoreRequest(env, target + (query.size ? "?" + query.toString() : ""), {
    method,
    body: JSON.stringify({ fields: encodeFields(fields) })
  });
}

export async function deleteDocument(env, collection, id) {
  return firestoreRequest(env, documentPath(collection, id), { method: "DELETE" });
}

export async function runQuery(env, structuredQuery, parentPath = "projects/" + PROJECT_ID + "/databases/(default)/documents") {
  const path = parentPath + ":runQuery";
  const rows = await firestoreRequest(env, path, {
    method: "POST",
    body: JSON.stringify({ structuredQuery })
  });
  return (Array.isArray(rows) ? rows : [])
    .filter(row => row.document)
    .map(row => ({
      id: row.document.name.split("/").pop(),
      name: row.document.name,
      updateTime: row.document.updateTime,
      data: decodeFields(row.document.fields)
    }));
}

export async function commitWrites(env, writes) {
  const path = "projects/" + PROJECT_ID + "/databases/(default)/documents:commit";
  return firestoreRequest(env, path, {
    method: "POST",
    body: JSON.stringify({ writes })
  });
}

export { encodeValue, decodeValue, encodeFields, decodeFields };

export async function getServiceAccessToken(env) { return accessToken(env); }
