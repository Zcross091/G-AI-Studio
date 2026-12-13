use std::sync::Arc;

use futures_util::StreamExt;
use serde_json::{json, Value};
use tauri::{AppHandle, Emitter};
use tokio::sync::{oneshot, Mutex};

use crate::models::{GeminiStreamEvent, GeminiStreamRequest};
use crate::{oauth, storage};

pub struct ActiveStreamHandle {
    pub stream_id: String,
    pub cancel_tx: oneshot::Sender<()>,
}

pub type SharedStreamHandle = Arc<Mutex<Option<ActiveStreamHandle>>>;

enum GeminiCredential {
    ApiKey(String),
    OAuthBearer {
        token: String,
        gcp_project_id: Option<String>,
    },
}

fn sanitize_model(model: &str) -> &str {
    match model.trim() {
        "gemini-4-hydrogen"
        | "gemini-4-neon"
        | "gemini-4-carbon"
        | "gemini-3.5-flash-lite" => model.trim(),
        _ => "gemini-4-hydrogen",
    }
}

fn sanitize_thinking_level(model: &str, level: Option<&str>) -> Option<&'static str> {
    let raw = level?.trim().to_uppercase();
    match (model, raw.as_str()) {
        ("gemini-4-hydrogen" | "gemini-4-neon", "XHIGH") => Some("XHIGH"),
        ("gemini-4-hydrogen" | "gemini-4-neon" | "gemini-4-carbon" | "gemini-3.5-flash-lite", "HIGH") => Some("HIGH"),
        ("gemini-4-hydrogen" | "gemini-4-neon" | "gemini-4-carbon" | "gemini-3.5-flash-lite", "MEDIUM") => Some("MEDIUM"),
        ("gemini-4-hydrogen" | "gemini-4-neon" | "gemini-4-carbon" | "gemini-3.5-flash-lite", "LOW") => Some("LOW"),
        ("gemini-3.5-flash-lite", "MINIMAL") => Some("MINIMAL"),
        _ => None,
    }
}

fn format_api_error(status: u16, body: &str, using_oauth: bool) -> String {
    if let Ok(parsed) = serde_json::from_str::<Value>(body) {
        let msg = parsed
            .pointer("/error/message")
            .and_then(|v| v.as_str())
            .unwrap_or("");
        let api_status = parsed
            .pointer("/error/status")
            .and_then(|v| v.as_str())
            .unwrap_or("");

        if status == 401 || (using_oauth && status == 403) {
            return format!(
                "Google OAuth authorization error ({status} {api_status}). Verify that Generative Language API is enabled on your Google Cloud project (or open Google Pro Window to use your consumer Google AI Pro subscription directly). {msg}"
            );
        }

        if (status == 400 && api_status == "INVALID_ARGUMENT" && msg.to_lowercase().contains("api key"))
            || msg.to_lowercase().contains("api_key_invalid")
            || status == 403
        {
            return format!(
                "Gemini API rejected the key ({status} {api_status}). Check your personal Gemini API key in Settings. {msg}"
            );
        }
        if status == 429 {
            return format!(
                "Rate limit or quota reached (429 RESOURCE_EXHAUSTED). Wait briefly or use Google Pro Window for your consumer Pro plan quota. {msg}"
            );
        }
        if status == 404 {
            return format!(
                "Requested model was not found (404 NOT_FOUND). Try switching to gemini-4-hydrogen. {msg}"
            );
        }
        if !msg.is_empty() {
            return format!("Gemini API error ({status}): {msg}");
        }
    }
    format!("Gemini API request failed with HTTP {status}.")
}

fn emit_stream_event(app: &AppHandle, event: GeminiStreamEvent) {
    let _ = app.emit("gemini:stream", event);
}

pub async fn start_stream(
    app: AppHandle,
    active_stream: SharedStreamHandle,
    req: GeminiStreamRequest,
    auth_mode: String,
    gcp_project_id: String,
) -> Result<(), String> {
    let using_oauth = auth_mode == "oauth";
    let credential = if using_oauth {
        let token = oauth::get_valid_access_token().await?;
        let trimmed_proj = gcp_project_id.trim().to_string();
        GeminiCredential::OAuthBearer {
            token,
            gcp_project_id: if trimmed_proj.is_empty() {
                None
            } else {
                Some(trimmed_proj)
            },
        }
    } else {
        GeminiCredential::ApiKey(storage::read_api_key()?)
    };

    let model = sanitize_model(&req.model).to_string();

    // Cancel any existing in-flight stream cleanly before starting a new one
    {
        let mut guard = active_stream.lock().await;
        if let Some(prev) = guard.take() {
            let _ = prev.cancel_tx.send(());
        }
    }

    let (cancel_tx, mut cancel_rx) = oneshot::channel::<()>();
    {
        let mut guard = active_stream.lock().await;
        *guard = Some(ActiveStreamHandle {
            stream_id: req.stream_id.clone(),
            cancel_tx,
        });
    }

    let contents: Vec<Value> = req
        .history
        .iter()
        .filter(|turn| !turn.text.trim().is_empty())
        .map(|turn| {
            let role = if turn.role == "model" { "model" } else { "user" };
            json!({
                "role": role,
                "parts": [{ "text": turn.text }]
            })
        })
        .collect();

    if contents.is_empty() {
        return Err("Cannot send an empty prompt.".to_string());
    }

    let mut payload = json!({
        "contents": contents
    });

    if !req.system_instruction.trim().is_empty() {
        payload["systemInstruction"] = json!({
            "parts": [{ "text": req.system_instruction.trim() }]
        });
    }

    let mut thinking_cfg = json!({
        "includeThoughts": true
    });
    if let Some(level) = sanitize_thinking_level(&model, req.thinking_level.as_deref()) {
        thinking_cfg["thinkingLevel"] = json!(level);
    }
    payload["generationConfig"] = json!({
        "thinkingConfig": thinking_cfg
    });

    let stream_id = req.stream_id.clone();
    let session_id = req.session_id.clone();
    let turn_id = req.turn_id.clone();

    tauri::async_runtime::spawn(async move {
        let client = reqwest::Client::builder()
            .timeout(std::time::Duration::from_secs(180))
            .build();

        let client = match client {
            Ok(c) => c,
            Err(e) => {
                emit_stream_event(
                    &app,
                    GeminiStreamEvent {
                        stream_id: stream_id.clone(),
                        session_id,
                        turn_id,
                        kind: "error".to_string(),
                        text: None,
                        error: Some(format!("Failed to initialize HTTPS client: {e}")),
                    },
                );
                return;
            }
        };

        let url = format!(
            "https://generativelanguage.googleapis.com/v1beta/models/{model}:streamGenerateContent?alt=sse"
        );

        let mut request_builder = client
            .post(&url)
            .header("Content-Type", "application/json")
            .json(&payload);

        match &credential {
            GeminiCredential::ApiKey(key) => {
                request_builder = request_builder.header("x-goog-api-key", key);
            }
            GeminiCredential::OAuthBearer {
                token,
                gcp_project_id,
            } => {
                request_builder = request_builder.bearer_auth(token);
                if let Some(proj) = gcp_project_id {
                    request_builder = request_builder.header("x-goog-user-project", proj);
                }
            }
        }

        let response = tokio::select! {
            _ = &mut cancel_rx => {
                emit_stream_event(
                    &app,
                    GeminiStreamEvent {
                        stream_id: stream_id.clone(),
                        session_id,
                        turn_id,
                        kind: "aborted".to_string(),
                        text: None,
                        error: None,
                    },
                );
                return;
            }
            res = request_builder.send() => res
        };

        let response = match response {
            Ok(resp) => resp,
            Err(e) => {
                emit_stream_event(
                    &app,
                    GeminiStreamEvent {
                        stream_id: stream_id.clone(),
                        session_id,
                        turn_id,
                        kind: "error".to_string(),
                        text: None,
                        error: Some(format!(
                            "Could not reach Google Gemini API. Check your internet connection. ({e})"
                        )),
                    },
                );
                return;
            }
        };

        if !response.status().is_success() {
            let status = response.status().as_u16();
            let err_body = response.text().await.unwrap_or_default();
            emit_stream_event(
                &app,
                GeminiStreamEvent {
                    stream_id: stream_id.clone(),
                    session_id,
                    turn_id,
                    kind: "error".to_string(),
                    text: None,
                    error: Some(format_api_error(status, &err_body, using_oauth)),
                },
            );
            return;
        }

        let mut bytes_stream = response.bytes_stream();
        let mut buffer = String::new();
        let mut aborted = false;

        loop {
            let next_chunk = tokio::select! {
                _ = &mut cancel_rx => {
                    aborted = true;
                    break;
                }
                chunk = bytes_stream.next() => chunk
            };

            let Some(chunk_res) = next_chunk else {
                break;
            };

            match chunk_res {
                Ok(bytes) => {
                    let chunk_str = String::from_utf8_lossy(&bytes);
                    buffer.push_str(&chunk_str);

                    while let Some(newline_idx) = buffer.find('\n') {
                        let line = buffer[..newline_idx].trim_end_matches('\r').to_string();
                        buffer.drain(..=newline_idx);

                        let Some(raw_json) = line.strip_prefix("data:") else {
                            continue;
                        };
                        let raw_json = raw_json.trim();
                        if raw_json.is_empty() || raw_json == "[DONE]" {
                            continue;
                        }

                        if let Ok(parsed) = serde_json::from_str::<Value>(raw_json) {
                            if let Some(parts) = parsed
                                .pointer("/candidates/0/content/parts")
                                .and_then(|v| v.as_array())
                            {
                                for part in parts {
                                    let Some(text) = part.get("text").and_then(|t| t.as_str()) else {
                                        continue;
                                    };
                                    if text.is_empty() {
                                        continue;
                                    }
                                    let is_thought = part
                                        .get("thought")
                                        .and_then(|v| v.as_bool())
                                        .unwrap_or(false);
                                    emit_stream_event(
                                        &app,
                                        GeminiStreamEvent {
                                            stream_id: stream_id.clone(),
                                            session_id: session_id.clone(),
                                            turn_id: turn_id.clone(),
                                            kind: if is_thought {
                                                "thought".to_string()
                                            } else {
                                                "delta".to_string()
                                            },
                                            text: Some(text.to_string()),
                                            error: None,
                                        },
                                    );
                                }
                            }
                        }
                    }
                }
                Err(e) => {
                    emit_stream_event(
                        &app,
                        GeminiStreamEvent {
                            stream_id: stream_id.clone(),
                            session_id: session_id.clone(),
                            turn_id: turn_id.clone(),
                            kind: "error".to_string(),
                            text: None,
                            error: Some(format!("Stream interrupted: {e}")),
                        },
                    );
                    let mut guard = active_stream.lock().await;
                    if guard
                        .as_ref()
                        .map(|h| h.stream_id == stream_id)
                        .unwrap_or(false)
                    {
                        *guard = None;
                    }
                    return;
                }
            }
        }

        {
            let mut guard = active_stream.lock().await;
            if guard
                .as_ref()
                .map(|h| h.stream_id == stream_id)
                .unwrap_or(false)
            {
                *guard = None;
            }
        }

        emit_stream_event(
            &app,
            GeminiStreamEvent {
                stream_id,
                session_id,
                turn_id,
                kind: if aborted {
                    "aborted".to_string()
                } else {
                    "done".to_string()
                },
                text: None,
                error: None,
            },
        );
    });

    Ok(())
}

pub async fn abort_stream(active_stream: SharedStreamHandle) {
    let mut guard = active_stream.lock().await;
    if let Some(handle) = guard.take() {
        let _ = handle.cancel_tx.send(());
    }
}
