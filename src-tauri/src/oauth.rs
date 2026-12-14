use std::collections::HashMap;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use base64::engine::general_purpose::{STANDARD as B64_STANDARD, URL_SAFE_NO_PAD as B64_URL_SAFE};
use base64::Engine as _;
use ring::rand::SystemRandom;
use ring::signature::{RsaKeyPair, RSA_PKCS1_SHA256};
use serde_json::{json, Value};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpListener;
use url::Url;

use crate::models::{
    CredentialHealthInfo, OAuthProfile, ServiceAccountStatus, StoredOAuthCredentials,
    StoredServiceAccount,
};
use crate::storage;

const GOOGLE_AUTH_ENDPOINT: &str = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_ENDPOINT: &str = "https://oauth2.googleapis.com/token";
const GOOGLE_USERINFO_ENDPOINT: &str = "https://www.googleapis.com/oauth2/v3/userinfo";
const OAUTH_SCOPES: &str = "openid email profile https://www.googleapis.com/auth/generative-language";

fn now_epoch_secs() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

/// Pure-Rust SHA-256 (FIPS 180-4) for RFC 7636 PKCE S256 code challenge.
fn sha256(input: &[u8]) -> [u8; 32] {
    const K: [u32; 64] = [
        0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
        0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
        0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
        0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
        0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
        0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
        0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
        0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
    ];

    let mut h: [u32; 8] = [
        0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
        0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
    ];

    let bit_len = (input.len() as u64) * 8;
    let mut padded = input.to_vec();
    padded.push(0x80);
    while (padded.len() % 64) != 56 {
        padded.push(0);
    }
    padded.extend_from_slice(&bit_len.to_be_bytes());

    for chunk in padded.chunks_exact(64) {
        let mut w = [0u32; 64];
        for i in 0..16 {
            w[i] = u32::from_be_bytes([
                chunk[i * 4],
                chunk[i * 4 + 1],
                chunk[i * 4 + 2],
                chunk[i * 4 + 3],
            ]);
        }
        for i in 16..64 {
            let s0 = w[i - 15].rotate_right(7) ^ w[i - 15].rotate_right(18) ^ (w[i - 15] >> 3);
            let s1 = w[i - 2].rotate_right(17) ^ w[i - 2].rotate_right(19) ^ (w[i - 2] >> 10);
            w[i] = w[i - 16]
                .wrapping_add(s0)
                .wrapping_add(w[i - 7])
                .wrapping_add(s1);
        }

        let [mut a, mut b, mut c, mut d, mut e, mut f, mut g, mut hh] = h;
        for i in 0..64 {
            let s1 = e.rotate_right(6) ^ e.rotate_right(11) ^ e.rotate_right(25);
            let ch = (e & f) ^ ((!e) & g);
            let temp1 = hh
                .wrapping_add(s1)
                .wrapping_add(ch)
                .wrapping_add(K[i])
                .wrapping_add(w[i]);
            let s0 = a.rotate_right(2) ^ a.rotate_right(13) ^ a.rotate_right(22);
            let maj = (a & b) ^ (a & c) ^ (b & c);
            let temp2 = s0.wrapping_add(maj);

            hh = g;
            g = f;
            f = e;
            e = d.wrapping_add(temp1);
            d = c;
            c = b;
            b = a;
            a = temp1.wrapping_add(temp2);
        }

        h[0] = h[0].wrapping_add(a);
        h[1] = h[1].wrapping_add(b);
        h[2] = h[2].wrapping_add(c);
        h[3] = h[3].wrapping_add(d);
        h[4] = h[4].wrapping_add(e);
        h[5] = h[5].wrapping_add(f);
        h[6] = h[6].wrapping_add(g);
        h[7] = h[7].wrapping_add(hh);
    }

    let mut out = [0u8; 32];
    for (idx, word) in h.iter().enumerate() {
        out[idx * 4..idx * 4 + 4].copy_from_slice(&word.to_be_bytes());
    }
    out
}

fn base64url_encode(data: &[u8]) -> String {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
    let mut out = String::with_capacity((data.len() * 4).div_ceil(3));
    for chunk in data.chunks(3) {
        let b0 = chunk[0] as usize;
        let b1 = if chunk.len() > 1 { chunk[1] as usize } else { 0 };
        let b2 = if chunk.len() > 2 { chunk[2] as usize } else { 0 };

        out.push(TABLE[b0 >> 2] as char);
        out.push(TABLE[((b0 & 0x03) << 4) | (b1 >> 4)] as char);
        if chunk.len() > 1 {
            out.push(TABLE[((b1 & 0x0f) << 2) | (b2 >> 6)] as char);
        }
        if chunk.len() > 2 {
            out.push(TABLE[b2 & 0x3f] as char);
        }
    }
    out
}

fn random_token(byte_len: usize) -> String {
    let mut buf = Vec::with_capacity(byte_len);
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(1);
    let mut seed: u64 = (nanos as u64) ^ ((nanos >> 64) as u64) ^ (std::process::id() as u64);
    for i in 0..byte_len {
        seed = seed.wrapping_mul(6364136223846793005).wrapping_add(1442695040888963407 ^ (i as u64));
        buf.push((seed >> 24) as u8);
    }
    base64url_encode(&buf)
}

fn open_system_browser(target_url: &str) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("rundll32")
            .args(["url.dll,FileProtocolHandler", target_url])
            .spawn()
            .map_err(|e| format!("Failed to open Windows browser for Google sign-in: {e}"))?;
        return Ok(());
    }

    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg(target_url)
            .spawn()
            .map_err(|e| format!("Failed to open browser: {e}"))?;
        return Ok(());
    }

    #[cfg(all(unix, not(target_os = "macos")))]
    {
        std::process::Command::new("xdg-open")
            .arg(target_url)
            .spawn()
            .map_err(|e| format!("Failed to open browser: {e}"))?;
        return Ok(());
    }
}

fn callback_html(title: &str, message: &str) -> String {
    format!(
        "HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nConnection: close\r\n\r\n<!doctype html><html><body style=\"background:#0B0D11;color:#F3F4F6;font-family:Segoe UI,sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;\"><div style=\"max-width:420px;padding:28px;border:1px solid #232834;border-radius:12px;background:#12151B;\"><h2 style=\"margin:0 0 8px 0;font-size:16px;\">{title}</h2><p style=\"margin:0;color:#9CA3AF;font-size:13px;line-height:1.5;\">{message}</p></div></body></html>"
    )
}

pub async fn run_pkce_oauth_flow(
    client_id: String,
    client_secret: Option<String>,
) -> Result<OAuthProfile, String> {
    let trimmed_client_id = client_id.trim().to_string();
    if trimmed_client_id.is_empty() {
        return Err(
            "Enter your Google Desktop OAuth Client ID before starting the OAuth flow.".to_string(),
        );
    }

    let listener = TcpListener::bind("127.0.0.1:0")
        .await
        .map_err(|e| format!("Failed to bind local OAuth callback port: {e}"))?;
    let port = listener
        .local_addr()
        .map_err(|e| format!("Failed to read OAuth callback address: {e}"))?
        .port();
    let redirect_uri = format!("http://127.0.0.1:{port}/callback");

    let code_verifier = random_token(48);
    let code_challenge = base64url_encode(&sha256(code_verifier.as_bytes()));
    let expected_state = random_token(24);

    let mut auth_url = Url::parse(GOOGLE_AUTH_ENDPOINT)
        .map_err(|e| format!("Failed to build Google OAuth URL: {e}"))?;
    auth_url
        .query_pairs_mut()
        .append_pair("client_id", &trimmed_client_id)
        .append_pair("redirect_uri", &redirect_uri)
        .append_pair("response_type", "code")
        .append_pair("scope", OAUTH_SCOPES)
        .append_pair("access_type", "offline")
        .append_pair("prompt", "consent")
        .append_pair("state", &expected_state)
        .append_pair("code_challenge", &code_challenge)
        .append_pair("code_challenge_method", "S256");

    open_system_browser(auth_url.as_str())?;

    let (mut socket, _) = tokio::time::timeout(Duration::from_secs(180), listener.accept())
        .await
        .map_err(|_| "Google OAuth sign-in timed out after 3 minutes.".to_string())?
        .map_err(|e| format!("Failed receiving OAuth callback: {e}"))?;

    let mut buf = [0u8; 4096];
    let n = socket
        .read(&mut buf)
        .await
        .map_err(|e| format!("Failed reading OAuth callback request: {e}"))?;
    let req_text = String::from_utf8_lossy(&buf[..n]);
    let first_line = req_text.lines().next().unwrap_or("");
    let raw_target = first_line.split_whitespace().nth(1).unwrap_or("/");

    let parsed_callback = Url::parse(&format!("http://127.0.0.1{raw_target}"))
        .map_err(|e| format!("Malformed OAuth callback query: {e}"))?;

    let params: HashMap<String, String> = parsed_callback.query_pairs().into_owned().collect();

    if let Some(err) = params.get("error") {
        let resp = callback_html(
            "Sign-in cancelled",
            "Google did not complete sign-in. You can close this browser tab and return to G AI Studio.",
        );
        let _ = socket.write_all(resp.as_bytes()).await;
        return Err(format!("Google OAuth returned error: {err}"));
    }

    if params.get("state").map(String::as_str) != Some(expected_state.as_str()) {
        let resp = callback_html(
            "Verification failed",
            "OAuth state mismatch detected. Close this tab and retry sign-in from G AI Studio.",
        );
        let _ = socket.write_all(resp.as_bytes()).await;
        return Err("OAuth state verification failed.".to_string());
    }

    let Some(auth_code) = params.get("code") else {
        let resp = callback_html("Missing code", "Authorization code was not received.");
        let _ = socket.write_all(resp.as_bytes()).await;
        return Err("Missing authorization code from Google callback.".to_string());
    };

    let resp = callback_html(
        "Google Account Connected",
        "Authentication succeeded. You can close this tab and return to G AI Studio.",
    );
    let _ = socket.write_all(resp.as_bytes()).await;
    drop(socket);

    // Exchange authorization code for tokens
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(30))
        .build()
        .map_err(|e| format!("Failed to initialize HTTPS client: {e}"))?;

    let mut form_params = vec![
        ("client_id", trimmed_client_id.as_str()),
        ("code", auth_code.as_str()),
        ("code_verifier", code_verifier.as_str()),
        ("grant_type", "authorization_code"),
        ("redirect_uri", redirect_uri.as_str()),
    ];
    let trimmed_secret = client_secret.as_deref().map(str::trim).filter(|s| !s.is_empty());
    if let Some(secret) = trimmed_secret {
        form_params.push(("client_secret", secret));
    }

    let token_res = client
        .post(GOOGLE_TOKEN_ENDPOINT)
        .form(&form_params)
        .send()
        .await
        .map_err(|e| format!("Token exchange request failed: {e}"))?;

    if !token_res.status().is_success() {
        let status = token_res.status().as_u16();
        let body = token_res.text().await.unwrap_or_default();
        return Err(format!("Google token exchange failed ({status}): {body}"));
    }

    let token_json: Value = token_res
        .json()
        .await
        .map_err(|e| format!("Failed to parse OAuth token response: {e}"))?;

    let access_token = token_json
        .get("access_token")
        .and_then(Value::as_str)
        .ok_or_else(|| "Google token response omitted access_token.".to_string())?
        .to_string();
    let refresh_token = token_json
        .get("refresh_token")
        .and_then(Value::as_str)
        .map(ToString::to_string);
    let expires_in = token_json
        .get("expires_in")
        .and_then(Value::as_u64)
        .unwrap_or(3600);

    // Fetch Google account profile
    let user_res = client
        .get(GOOGLE_USERINFO_ENDPOINT)
        .bearer_auth(&access_token)
        .send()
        .await
        .map_err(|e| format!("Failed to fetch Google user profile: {e}"))?;

    if !user_res.status().is_success() {
        let status = user_res.status().as_u16();
        return Err(format!("Google profile lookup failed ({status})."));
    }

    let user_json: Value = user_res
        .json()
        .await
        .map_err(|e| format!("Failed to parse Google user profile: {e}"))?;

    let profile = OAuthProfile {
        email: user_json
            .get("email")
            .and_then(Value::as_str)
            .unwrap_or("Google Account")
            .to_string(),
        name: user_json
            .get("name")
            .and_then(Value::as_str)
            .map(ToString::to_string),
        picture: user_json
            .get("picture")
            .and_then(Value::as_str)
            .map(ToString::to_string),
    };

    let stored = StoredOAuthCredentials {
        client_id: trimmed_client_id,
        client_secret: trimmed_secret.map(ToString::to_string),
        access_token,
        refresh_token,
        expires_at: now_epoch_secs().saturating_add(expires_in),
        profile: profile.clone(),
    };
    storage::save_oauth_credentials(&stored)?;

    Ok(profile)
}

pub async fn get_valid_access_token() -> Result<String, String> {
    let mut creds = storage::load_oauth_credentials().ok_or_else(|| {
        "No Google OAuth account connected. Sign in with Google inside Settings first.".to_string()
    })?;

    let now = now_epoch_secs();
    if creds.expires_at > now.saturating_add(60) {
        return Ok(creds.access_token);
    }

    let Some(refresh_token) = creds.refresh_token.clone() else {
        return Err(
            "Google OAuth session expired and no refresh token was issued. Re-sign in from Settings."
                .to_string(),
        );
    };

    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(30))
        .build()
        .map_err(|e| format!("Failed to initialize HTTPS client: {e}"))?;

    let mut form_params = vec![
        ("client_id", creds.client_id.as_str()),
        ("refresh_token", refresh_token.as_str()),
        ("grant_type", "refresh_token"),
    ];
    if let Some(secret) = creds.client_secret.as_deref().filter(|s| !s.is_empty()) {
        form_params.push(("client_secret", secret));
    }

    let res = client
        .post(GOOGLE_TOKEN_ENDPOINT)
        .form(&form_params)
        .send()
        .await
        .map_err(|e| format!("Failed refreshing Google OAuth token: {e}"))?;

    if !res.status().is_success() {
        return Err(
            "Google OAuth session expired and could not be refreshed. Sign in again in Settings."
                .to_string(),
        );
    }

    let json: Value = res
        .json()
        .await
        .map_err(|e| format!("Failed parsing refreshed OAuth token: {e}"))?;

    let new_token = json
        .get("access_token")
        .and_then(Value::as_str)
        .ok_or_else(|| "Google refresh response missing access_token.".to_string())?
        .to_string();
    let expires_in = json.get("expires_in").and_then(Value::as_u64).unwrap_or(3600);

    creds.access_token = new_token.clone();
    creds.expires_at = now_epoch_secs().saturating_add(expires_in);
    storage::save_oauth_credentials(&creds)?;

    Ok(new_token)
}

fn decode_pkcs8_pem(pem: &str) -> Result<Vec<u8>, String> {
    let mut b64 = String::with_capacity(pem.len());
    let mut in_body = false;
    for line in pem.lines() {
        let trimmed = line.trim();
        if trimmed.starts_with("-----BEGIN PRIVATE KEY-----") {
            in_body = true;
            continue;
        }
        if trimmed.starts_with("-----END PRIVATE KEY-----") {
            break;
        }
        if in_body || !trimmed.starts_with("-----") {
            b64.push_str(trimmed);
        }
    }
    if b64.is_empty() {
        return Err("Service account private_key PEM is empty or invalid.".to_string());
    }
    B64_STANDARD
        .decode(b64.as_bytes())
        .map_err(|e| format!("Failed decoding service account PKCS#8 private key: {e}"))
}

fn sign_rs256_jwt(
    client_email: &str,
    private_key_pem: &str,
    token_uri: &str,
) -> Result<String, String> {
    let der = decode_pkcs8_pem(private_key_pem)?;
    let key_pair = RsaKeyPair::from_pkcs8(&der)
        .map_err(|e| format!("Invalid RSA PKCS#8 private key in service account JSON: {e}"))?;

    let now = now_epoch_secs();
    let header = serde_json::to_vec(&json!({
        "alg": "RS256",
        "typ": "JWT"
    }))
    .map_err(|e| format!("Failed encoding JWT header: {e}"))?;
    let claims = serde_json::to_vec(&json!({
        "iss": client_email,
        "scope": "https://www.googleapis.com/auth/generative-language https://www.googleapis.com/auth/cloud-platform",
        "aud": token_uri,
        "iat": now,
        "exp": now.saturating_add(3600),
    }))
    .map_err(|e| format!("Failed encoding JWT claims: {e}"))?;

    let signing_input = format!(
        "{}.{}",
        B64_URL_SAFE.encode(&header),
        B64_URL_SAFE.encode(&claims)
    );

    let rng = SystemRandom::new();
    let mut sig = vec![0u8; key_pair.public().modulus_len()];
    key_pair
        .sign(&RSA_PKCS1_SHA256, &rng, signing_input.as_bytes(), &mut sig)
        .map_err(|_| "Failed signing service account JWT assertion.".to_string())?;

    Ok(format!("{signing_input}.{}", B64_URL_SAFE.encode(&sig)))
}

async fn mint_service_account_token(sa: &mut StoredServiceAccount) -> Result<String, String> {
    let parsed_uri = Url::parse(sa.token_uri.trim())
        .map_err(|e| format!("Invalid service account token_uri: {e}"))?;
    if parsed_uri.scheme() != "https" {
        return Err("Service account token_uri must use https://.".to_string());
    }

    let assertion = sign_rs256_jwt(&sa.client_email, &sa.private_key_pem, parsed_uri.as_str())?;
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(30))
        .build()
        .map_err(|e| format!("Failed to initialize HTTPS client: {e}"))?;

    let res = client
        .post(parsed_uri.as_str())
        .form(&[
            ("grant_type", "urn:ietf:params:oauth:grant-type:jwt-bearer"),
            ("assertion", assertion.as_str()),
        ])
        .send()
        .await
        .map_err(|e| format!("Service account token request failed: {e}"))?;

    if !res.status().is_success() {
        let status = res.status().as_u16();
        let body = res.text().await.unwrap_or_default();
        return Err(format!("Service account token exchange failed ({status}): {body}"));
    }

    let token_json: Value = res
        .json()
        .await
        .map_err(|e| format!("Failed parsing service account token response: {e}"))?;

    let access_token = token_json
        .get("access_token")
        .and_then(Value::as_str)
        .ok_or_else(|| "Google token response omitted access_token.".to_string())?
        .to_string();
    let expires_in = token_json
        .get("expires_in")
        .and_then(Value::as_u64)
        .unwrap_or(3600);

    sa.access_token = Some(access_token.clone());
    sa.expires_at = now_epoch_secs().saturating_add(expires_in);
    storage::save_service_account(sa)?;

    Ok(access_token)
}

pub async fn connect_service_account_json(json_str: &str) -> Result<ServiceAccountStatus, String> {
    let parsed: Value = serde_json::from_str(json_str.trim())
        .map_err(|e| format!("Invalid JSON in service account key: {e}"))?;

    let kind = parsed.get("type").and_then(Value::as_str).unwrap_or("");
    if kind != "service_account" {
        return Err(
            "JSON key must have \"type\": \"service_account\" from Google Cloud IAM.".to_string(),
        );
    }

    let client_email = parsed
        .get("client_email")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .ok_or_else(|| "Service account JSON is missing client_email.".to_string())?
        .to_string();
    let private_key_pem = parsed
        .get("private_key")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .ok_or_else(|| "Service account JSON is missing private_key.".to_string())?
        .to_string();
    let token_uri = parsed
        .get("token_uri")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or(GOOGLE_TOKEN_ENDPOINT)
        .to_string();
    let project_id = parsed
        .get("project_id")
        .and_then(Value::as_str)
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());

    let mut sa = StoredServiceAccount {
        client_email: client_email.clone(),
        private_key_pem,
        token_uri: token_uri.clone(),
        project_id: project_id.clone(),
        access_token: None,
        expires_at: 0,
    };

    // Validate RSA key and exchange a live token immediately
    mint_service_account_token(&mut sa).await?;

    Ok(ServiceAccountStatus {
        client_email,
        project_id,
        token_uri,
    })
}

pub async fn get_valid_service_account_token() -> Result<String, String> {
    let mut sa = storage::load_service_account().ok_or_else(|| {
        "No Google Service Account key connected. Import a service account JSON in Settings first."
            .to_string()
    })?;

    let now = now_epoch_secs();
    if let Some(token) = sa.access_token.as_ref() {
        if !token.is_empty() && sa.expires_at > now.saturating_add(60) {
            return Ok(token.clone());
        }
    }

    mint_service_account_token(&mut sa).await
}

pub async fn check_credential_health(
    auth_mode: &str,
    gcp_project_id: &str,
    freellmapi_base_url: &str,
) -> Result<CredentialHealthInfo, String> {
    if auth_mode == "freellmapi" {
        return crate::gemini::check_freellmapi_health(freellmapi_base_url).await;
    }

    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(15))
        .build()
        .map_err(|e| format!("Failed to initialize HTTPS client: {e}"))?;

    let probe_url = "https://generativelanguage.googleapis.com/v1beta/models?pageSize=1";

    match auth_mode {
        "oauth" => {
            let token = get_valid_access_token().await?;
            let creds = storage::load_oauth_credentials();
            let mut req = client.get(probe_url).bearer_auth(&token);
            let trimmed_proj = gcp_project_id.trim();
            if !trimmed_proj.is_empty() {
                req = req.header("x-goog-user-project", trimmed_proj);
            }
            let res = req
                .send()
                .await
                .map_err(|e| format!("Failed probing Gemini API with OAuth token: {e}"))?;
            let status = res.status();
            let account_label = creds.as_ref().map(|c| c.profile.email.clone());
            let expires_at = creds.as_ref().map(|c| c.expires_at);
            if status.is_success() {
                Ok(CredentialHealthInfo {
                    ok: true,
                    auth_mode: auth_mode.to_string(),
                    summary: "OAuth 2.0 token active and authorized for Gemini API.".to_string(),
                    expires_at,
                    scope: Some(OAUTH_SCOPES.to_string()),
                    account_label,
                })
            } else {
                let body = res.text().await.unwrap_or_default();
                Ok(CredentialHealthInfo {
                    ok: false,
                    auth_mode: auth_mode.to_string(),
                    summary: format!("Gemini API returned HTTP {} ({})", status.as_u16(), body.chars().take(180).collect::<String>()),
                    expires_at,
                    scope: Some(OAUTH_SCOPES.to_string()),
                    account_label,
                })
            }
        }
        "serviceAccount" => {
            let token = get_valid_service_account_token().await?;
            let sa = storage::load_service_account();
            let mut req = client.get(probe_url).bearer_auth(&token);
            let effective_proj = if !gcp_project_id.trim().is_empty() {
                Some(gcp_project_id.trim().to_string())
            } else {
                sa.as_ref().and_then(|s| s.project_id.clone())
            };
            if let Some(proj) = effective_proj {
                req = req.header("x-goog-user-project", proj);
            }
            let res = req
                .send()
                .await
                .map_err(|e| format!("Failed probing Gemini API with service account: {e}"))?;
            let status = res.status();
            let account_label = sa.as_ref().map(|s| s.client_email.clone());
            let expires_at = sa.as_ref().map(|s| s.expires_at);
            if status.is_success() {
                Ok(CredentialHealthInfo {
                    ok: true,
                    auth_mode: auth_mode.to_string(),
                    summary: "Service Account JWT token active and authorized for Gemini API.".to_string(),
                    expires_at,
                    scope: Some("generative-language cloud-platform".to_string()),
                    account_label,
                })
            } else {
                let body = res.text().await.unwrap_or_default();
                Ok(CredentialHealthInfo {
                    ok: false,
                    auth_mode: auth_mode.to_string(),
                    summary: format!("Gemini API returned HTTP {} ({})", status.as_u16(), body.chars().take(180).collect::<String>()),
                    expires_at,
                    scope: Some("generative-language cloud-platform".to_string()),
                    account_label,
                })
            }
        }
        _ => {
            let key = storage::read_api_key()?;
            let res = client
                .get(probe_url)
                .header("x-goog-api-key", &key)
                .send()
                .await
                .map_err(|e| format!("Failed probing Gemini API with API key: {e}"))?;
            let status = res.status();
            if status.is_success() {
                Ok(CredentialHealthInfo {
                    ok: true,
                    auth_mode: "apiKey".to_string(),
                    summary: "Personal Gemini API key verified against Gemini API.".to_string(),
                    expires_at: None,
                    scope: Some("generativelanguage.googleapis.com".to_string()),
                    account_label: None,
                })
            } else {
                let body = res.text().await.unwrap_or_default();
                Ok(CredentialHealthInfo {
                    ok: false,
                    auth_mode: "apiKey".to_string(),
                    summary: format!("Gemini API rejected API key (HTTP {}): {}", status.as_u16(), body.chars().take(180).collect::<String>()),
                    expires_at: None,
                    scope: None,
                    account_label: None,
                })
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn decode_pkcs8_pem_rejects_empty() {
        assert!(decode_pkcs8_pem("-----BEGIN PRIVATE KEY-----\n-----END PRIVATE KEY-----").is_err());
    }
}
