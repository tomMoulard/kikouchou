//! URL shapes this service answers, and what each one returns.
//!
//! ```text
//!   /                               302 to the landing page
//!   /fr/OMIMwxRIi6TF_KP6            the preview page, in French
//!   /en/OMIMwxRIi6TF_KP6            the same page, in English
//!   /fr/OMIMwxRIi6TF_KP6/card.png   the 1200x630 card that page points at
//!   /OMIMwxRIi6TF_KP6               no language: 302 to the negotiated one
//!   /fr/t/mLq8Xb2rTn4wQ1zc           a trip template, in French
//!   /fr/t/mLq8Xb2rTn4wQ1zc/card.png  its card
//!   /t/mLq8Xb2rTn4wQ1zc              no language: 302 to the negotiated one
//!   /healthz                        for the container's health check
//!   /robots.txt                     permissive; see `page.rs` on why
//! ```
//!
//! The language lives in the path rather than in a query parameter or a header
//! because a crawler's `Accept-Language` describes a data centre, not the group
//! chat the card lands in. Whoever shares the trip picks the language, and the
//! link carries it.
//!
//! [`route`] is a plain function over a method, a path and a header, returning a
//! status, headers and a body. Nothing here touches a socket, so every route is
//! tested without listening on a port.

use std::future::Future;

use crate::config::Config;
use crate::i18n::{negotiate_language, Language};
use crate::page::{
    render_preview_page, render_template_page, render_unavailable_page, PageContext,
};
use crate::trip_preview::{TemplatePreview, TripPreview};
use crate::trip_source::is_token_shaped;
use crate::trip_source::{LoadResult, TemplateResult};

// ============================================================================
// Types
// ============================================================================

/// What the HTTP layer writes out.
#[derive(Debug, Clone, PartialEq)]
pub struct RouteResponse {
    pub status: u16,
    pub headers: Vec<(&'static str, String)>,
    pub body: Vec<u8>,
    /// What the access log records. Never a token, never a trip name.
    pub outcome: &'static str,
}

impl RouteResponse {
    /// The body as text. For the tests, and for nothing else.
    #[cfg(test)]
    fn text(&self) -> String {
        String::from_utf8_lossy(&self.body).into_owned()
    }

    #[cfg(test)]
    fn header(&self, name: &str) -> Option<&str> {
        self.headers
            .iter()
            .find(|(key, _)| *key == name)
            .map(|(_, value)| value.as_str())
    }
}

/// What the router needs from the outside world.
///
/// A trait rather than two closures, so the tests can answer with a fixed trip
/// and count what was asked of them.
pub trait Backend: Sync {
    /// Resolves a token to a trip, or to the reason there is none.
    fn load_trip(&self, token: &str) -> impl Future<Output = LoadResult> + Send;

    /// Renders and rasterises the card, or `None` when rendering failed.
    fn render_card(
        &self,
        preview: &TripPreview,
        language: Language,
        token: &str,
    ) -> impl Future<Output = Option<Vec<u8>>> + Send;

    /// Resolves a template token to what its card shows, or to the reason
    /// there is none.
    fn load_template(&self, token: &str) -> impl Future<Output = TemplateResult> + Send;

    /// Renders and rasterises a template card, or `None` when rendering failed.
    fn render_template_card(
        &self,
        preview: &TemplatePreview,
        language: Language,
        token: &str,
    ) -> impl Future<Output = Option<Vec<u8>>> + Send;
}

// ============================================================================
// Constants
// ============================================================================

const CARD_SEGMENT: &str = "card.png";

/// The segment that makes a link a template link rather than an invite.
///
/// Two namespaces, one host. A template token and an invite token look exactly
/// alike — same alphabet, same length — so without this the service would have
/// to guess which table to look in, and a collision would be a security
/// question rather than a 404.
const TEMPLATE_SEGMENT: &str = "t";
const HTML: &str = "text/html; charset=utf-8";
const TEXT: &str = "text/plain; charset=utf-8";
const JSON: &str = "application/json";

/// An hour: the operating system re-reads an app-link file on its own
/// schedule, and a changed key should not wait on a day-long cache.
const APP_LINK_CACHE_SECONDS: u64 = 3600;

/// The language a 404 speaks when the path did not name one.
///
/// English, and deliberately not `DEFAULT_LANGUAGE`. That default is French
/// because the app's own users are; whoever followed a URL this service does
/// not recognise is not one of them yet, and English is the wider net for a
/// page whose whole content is "this link does not work". A path that *does*
/// name a language still wins — `/fr/<dead token>` stays French, card included.
const FALLBACK_LANGUAGE: Language = Language::En;

// ============================================================================
// Internal helpers
// ============================================================================

/// Splits a path into its non-empty, percent-decoded segments.
fn segments_of(path: &str) -> Vec<String> {
    path.split('/')
        .filter(|segment| !segment.is_empty())
        .map(percent_decode)
        .collect()
}

/// Decodes `%XX` escapes, leaving anything malformed exactly as it arrived.
///
/// A broken escape is not a token, and passing it through unchanged keeps the
/// 404 path from having to care.
fn percent_decode(segment: &str) -> String {
    let bytes = segment.as_bytes();
    let mut out: Vec<u8> = Vec::with_capacity(bytes.len());
    let mut index = 0;
    while index < bytes.len() {
        if bytes[index] == b'%' && index + 2 < bytes.len() {
            let hex = std::str::from_utf8(&bytes[index + 1..index + 3]).ok();
            if let Some(byte) = hex.and_then(|hex| u8::from_str_radix(hex, 16).ok()) {
                out.push(byte);
                index += 3;
                continue;
            }
        }
        out.push(bytes[index]);
        index += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

/// Sent with everything.
///
/// `nosniff` because this service returns HTML built from a trip name somebody
/// typed. Every one of those is escaped on the way out, and a browser that
/// declines to guess a content type is the second lock on the same door.
fn base_headers() -> Vec<(&'static str, String)> {
    vec![
        ("x-content-type-options", "nosniff".to_owned()),
        ("referrer-policy", "no-referrer".to_owned()),
    ]
}

fn respond(
    status: u16,
    content_type: &'static str,
    body: Vec<u8>,
    outcome: &'static str,
    cache_seconds: u64,
) -> RouteResponse {
    let mut headers = base_headers();
    headers.push(("content-type", content_type.to_owned()));
    headers.push(("content-length", body.len().to_string()));
    headers.push((
        "cache-control",
        if cache_seconds > 0 {
            format!("public, max-age={cache_seconds}")
        } else {
            "no-store".to_owned()
        },
    ));
    RouteResponse {
        status,
        headers,
        body,
        outcome,
    }
}

fn redirect(location: String, outcome: &'static str) -> RouteResponse {
    let mut headers = base_headers();
    headers.push(("location", location));
    headers.push(("cache-control", "no-store".to_owned()));
    headers.push(("content-length", "0".to_owned()));
    RouteResponse {
        status: 302,
        headers,
        body: Vec::new(),
        outcome,
    }
}

// ============================================================================
// Public API
// ============================================================================

/// Answers one request.
pub async fn route<B: Backend>(
    backend: &B,
    config: &Config,
    method: &str,
    path: &str,
    accept_language: Option<&str>,
) -> RouteResponse {
    if method != "GET" && method != "HEAD" {
        return respond(
            405,
            TEXT,
            b"Method not allowed".to_vec(),
            "method-not-allowed",
            0,
        );
    }

    let segments = segments_of(path);
    let context_for = |language: Language, token: &str| PageContext {
        share_origin: config.share_origin.clone(),
        app_origin: config.app_origin.clone(),
        language,
        token: token.to_owned(),
    };
    let unavailable = |language: Language, outcome: &'static str, status: u16| {
        respond(
            status,
            HTML,
            render_unavailable_page(&context_for(language, "")).into_bytes(),
            outcome,
            0,
        )
    };

    let Some(first) = segments.first() else {
        // The root is somebody who typed the host by hand, not an invite: the
        // landing page tells them what the app is.
        return redirect(config.home_url.clone(), "root");
    };
    if segments.len() == 1 && first == "healthz" {
        return respond(200, TEXT, b"ok".to_vec(), "healthz", 0);
    }
    // The app-link files, read by iOS and Android to let a tap open the store
    // app (`app_links`). 404 until the ids are configured.
    if segments.len() == 2 && first == ".well-known" {
        let document = match segments[1].as_str() {
            "apple-app-site-association" => {
                crate::app_links::apple_app_site_association(&config.native)
            }
            "assetlinks.json" => crate::app_links::asset_links(&config.native),
            _ => None,
        };
        return match document {
            Some(document) => respond(
                200,
                JSON,
                document.to_string().into_bytes(),
                "app-links",
                APP_LINK_CACHE_SECONDS,
            ),
            None => respond(404, TEXT, b"Not found".to_vec(), "app-links-missing", 0),
        };
    }
    if segments.len() == 1 && first == "robots.txt" {
        return respond(
            200,
            TEXT,
            b"User-agent: *\nAllow: /\n".to_vec(),
            "robots",
            0,
        );
    }

    // `/<token>` and `/<token>/card.png`: the language is missing, so it is
    // negotiated once and the caller is sent to the canonical URL. One canonical
    // form per language is what stops a chat app caching the same trip twice.
    //
    // Only a token-shaped first segment earns that redirect. Anything else is
    // not an invite in any language, and bouncing `/wp-admin` into `/fr/wp-admin`
    // only spent a round trip to reach the same 404.
    let Some(language) = Language::parse(first) else {
        // `/t/<token>` counts too: the segment is one character, so it is not
        // token-shaped on its own, and without this a template link with no
        // language in it would 404 instead of being sent to one.
        let looks_like_a_link = is_token_shaped(first)
            || (first == TEMPLATE_SEGMENT
                && segments
                    .get(1)
                    .is_some_and(|second| is_token_shaped(second)));
        if !looks_like_a_link {
            return unavailable(FALLBACK_LANGUAGE, "unknown-path", 404);
        }
        let language = negotiate_language(accept_language);
        let rest = segments.join("/");
        return redirect(format!("/{language}/{rest}"), "negotiate-language");
    };

    let Some(second) = segments.get(1) else {
        return redirect(config.app_origin.clone(), "language-only");
    };

    // `/<lang>/t/<token>` and `/<lang>/t/<token>/card.png`: a trip template.
    if second == TEMPLATE_SEGMENT {
        let Some(token) = segments.get(2) else {
            return unavailable(language, "unknown-path", 404);
        };
        let wants_card = segments.len() == 4 && segments[3] == CARD_SEGMENT;
        if segments.len() > 3 && !wants_card {
            return unavailable(language, "unknown-path", 404);
        }

        let result = backend.load_template(token).await;
        let TemplateResult::Ok(preview) = result else {
            // The same reasoning as a dead invite, and the same body. A
            // template that was taken down and a token that never existed are
            // one fact to a stranger; only a failed read differs, and only in
            // its status, so a chat app does not cache a Supabase blip as gone.
            let status = if matches!(result, TemplateResult::Error) {
                503
            } else {
                404
            };
            return unavailable(language, result.outcome(), status);
        };

        if wants_card {
            return match backend
                .render_template_card(&preview, language, token)
                .await
            {
                Some(png) => {
                    let mut headers = base_headers();
                    headers.push(("content-type", "image/png".to_owned()));
                    headers.push(("content-length", png.len().to_string()));
                    headers.push((
                        "cache-control",
                        format!("public, max-age={}", config.cache_seconds),
                    ));
                    RouteResponse {
                        status: 200,
                        headers,
                        body: png,
                        outcome: "template-card",
                    }
                }
                None => respond(500, TEXT, b"Card unavailable".to_vec(), "card-failed", 0),
            };
        }

        return respond(
            200,
            HTML,
            render_template_page(&preview, &context_for(language, token)).into_bytes(),
            "template",
            config.cache_seconds,
        );
    }

    let token = second;
    let wants_card = segments.len() == 3 && segments[2] == CARD_SEGMENT;
    if segments.len() > 2 && !wants_card {
        return unavailable(language, "unknown-path", 404);
    }

    let result = backend.load_trip(token).await;
    let LoadResult::Ok(preview) = result else {
        // Every dead invite gets the same page and the same status. The reason
        // is logged; it is not told to the caller, because "revoked" and "never
        // existed" are different facts about somebody else's trip, and a
        // stranger with a guessed token learns neither.
        //
        // A read that *failed* is the one exception, and only in its status
        // code. 404 means gone, and a chat app caches gone: a Supabase blip, or
        // a missing grant, would otherwise leave every live link in every chat
        // showing "no longer valid" long after the service recovered. 503 says
        // "ask again later", which is what a transient failure is. The body
        // stays identical, so it still says nothing about the token.
        let status = if matches!(result, LoadResult::Error) {
            503
        } else {
            404
        };
        return unavailable(language, result.outcome(), status);
    };

    if wants_card {
        return match backend.render_card(&preview, language, token).await {
            Some(png) => {
                let mut headers = base_headers();
                headers.push(("content-type", "image/png".to_owned()));
                headers.push(("content-length", png.len().to_string()));
                headers.push((
                    "cache-control",
                    format!("public, max-age={}", config.cache_seconds),
                ));
                RouteResponse {
                    status: 200,
                    headers,
                    body: png,
                    outcome: "card",
                }
            }
            // The page still has its `og:` tags; only the picture is missing,
            // and a chat app that gets a 500 for the image shows the text card.
            None => respond(500, TEXT, b"Card unavailable".to_vec(), "card-failed", 0),
        };
    }

    respond(
        200,
        HTML,
        render_preview_page(&preview, &context_for(language, token)).into_bytes(),
        "preview",
        config.cache_seconds,
    )
}

// ============================================================================
// Tests
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;
    use crate::trip_preview::PreviewGuest;
    use std::sync::atomic::{AtomicUsize, Ordering};

    const TOKEN: &str = "OMIMwxRIi6TF_KP6";

    fn config() -> Config {
        Config {
            port: 8080,
            supabase_url: "https://ref.supabase.co".to_owned(),
            service_role_key: "never-logged".to_owned(),
            share_origin: "https://share.kikouchou.app".to_owned(),
            app_origin: "https://app.kikouchou.app".to_owned(),
            home_url: "https://kikouchou.app".to_owned(),
            cache_seconds: 300,
            posthog_host: None,
            posthog_key: None,
            vapid_private_key: None,
            vapid_subject: "mailto:admin@kikouchou.app".to_owned(),
            push_webhook_secret: None,
            push_send_mode: crate::config::SendMode::Direct,
            reminder_interval_secs: 3600,
            reminder_eve_hour_utc: 17,
            reminder_pickup_window_minutes: 180,
            notify_allowed_origins: vec!["https://app.kikouchou.app".to_owned()],
            native: crate::config::NativeAppsConfig::default(),
        }
    }

    fn preview() -> TripPreview {
        TripPreview {
            name: "Summer house".to_owned(),
            start_date: "2026-08-12".to_owned(),
            end_date: "2026-08-18".to_owned(),
            room_count: 2,
            guests: vec![PreviewGuest {
                id: "g1".to_owned(),
                acronym: "A".to_owned(),
                color: "#c62828".to_owned(),
            }],
            stays: Vec::new(),
        }
    }

    fn template() -> TemplatePreview {
        TemplatePreview {
            name: "Chalet Marmotte".to_owned(),
            location: Some("Chamonix".to_owned()),
            room_count: 3,
        }
    }

    struct Stub {
        result: LoadResult,
        template_result: TemplateResult,
        loads: AtomicUsize,
        renders: AtomicUsize,
        template_loads: AtomicUsize,
        template_renders: AtomicUsize,
    }

    impl Stub {
        fn answering(result: LoadResult) -> Self {
            Self {
                result,
                template_result: TemplateResult::Ok(Box::new(template())),
                loads: AtomicUsize::new(0),
                renders: AtomicUsize::new(0),
                template_loads: AtomicUsize::new(0),
                template_renders: AtomicUsize::new(0),
            }
        }

        fn live() -> Self {
            Self::answering(LoadResult::Ok(Box::new(preview())))
        }

        /// A stub whose invite half is dead, so a template test cannot pass by
        /// accidentally reading the invite path.
        fn answering_template(result: TemplateResult) -> Self {
            Self {
                template_result: result,
                ..Self::answering(LoadResult::NotFound)
            }
        }
    }

    impl Backend for Stub {
        async fn load_trip(&self, _token: &str) -> LoadResult {
            self.loads.fetch_add(1, Ordering::Relaxed);
            self.result.clone()
        }

        async fn render_card(
            &self,
            _preview: &TripPreview,
            _language: Language,
            _token: &str,
        ) -> Option<Vec<u8>> {
            self.renders.fetch_add(1, Ordering::Relaxed);
            Some(b"png-bytes".to_vec())
        }

        async fn load_template(&self, _token: &str) -> TemplateResult {
            self.template_loads.fetch_add(1, Ordering::Relaxed);
            self.template_result.clone()
        }

        async fn render_template_card(
            &self,
            _preview: &TemplatePreview,
            _language: Language,
            _token: &str,
        ) -> Option<Vec<u8>> {
            self.template_renders.fetch_add(1, Ordering::Relaxed);
            Some(b"template-png".to_vec())
        }
    }

    async fn get(stub: &Stub, path: &str) -> RouteResponse {
        route(stub, &config(), "GET", path, None).await
    }

    #[tokio::test]
    async fn answers_the_health_check_without_touching_the_database() {
        let stub = Stub::live();

        let reply = get(&stub, "/healthz").await;

        assert_eq!(reply.status, 200);
        assert_eq!(reply.text(), "ok");
        assert_eq!(stub.loads.load(Ordering::Relaxed), 0);
    }

    #[tokio::test]
    async fn lets_crawlers_in_through_robots_txt() {
        assert!(get(&Stub::live(), "/robots.txt")
            .await
            .text()
            .contains("Allow: /"));
    }

    #[tokio::test]
    async fn sends_the_bare_origin_to_the_landing_page() {
        for method in ["GET", "HEAD"] {
            let reply = route(&Stub::live(), &config(), method, "/", None).await;

            assert_eq!(reply.status, 302, "{method}");
            assert_eq!(
                reply.header("location"),
                Some("https://kikouchou.app"),
                "{method}"
            );
        }
    }

    #[tokio::test]
    async fn refuses_a_write() {
        let reply = route(
            &Stub::live(),
            &config(),
            "POST",
            &format!("/en/{TOKEN}"),
            None,
        )
        .await;

        assert_eq!(reply.status, 405);
    }

    #[tokio::test]
    async fn renders_the_preview_page_for_the_language_in_the_path() {
        let stub = Stub::live();

        let reply = get(&stub, &format!("/fr/{TOKEN}")).await;

        assert_eq!(reply.status, 200);
        assert_eq!(reply.header("content-type"), Some(HTML));
        assert_eq!(reply.header("cache-control"), Some("public, max-age=300"));
        assert!(reply.text().contains(r#"<html lang="fr">"#));
        assert_eq!(stub.loads.load(Ordering::Relaxed), 1);
    }

    // ------------------------------------------------------------------
    // Trip templates
    // ------------------------------------------------------------------

    #[tokio::test]
    async fn renders_the_template_page_behind_the_t_segment() {
        let stub = Stub::answering_template(TemplateResult::Ok(Box::new(template())));

        let reply = get(&stub, &format!("/fr/t/{TOKEN}")).await;

        assert_eq!(reply.status, 200);
        assert_eq!(reply.outcome, "template");
        assert!(reply.text().contains("Chalet Marmotte"));
        assert_eq!(stub.template_loads.load(Ordering::Relaxed), 1);
        // The invite half was never asked, which is the whole point of the
        // separate namespace.
        assert_eq!(stub.loads.load(Ordering::Relaxed), 0);
    }

    #[tokio::test]
    async fn a_template_page_never_carries_a_guest_or_a_date() {
        let stub = Stub::answering_template(TemplateResult::Ok(Box::new(template())));

        let body = get(&stub, &format!("/en/t/{TOKEN}")).await.text();

        // `preview()` is the invite fixture: its name, its dates and its guest
        // must not appear on a page drawn from a template.
        assert!(!body.contains("Summer house"));
        assert!(!body.contains("2026-08-12"));
    }

    #[tokio::test]
    async fn serves_the_template_card_as_a_png() {
        let stub = Stub::answering_template(TemplateResult::Ok(Box::new(template())));

        let reply = get(&stub, &format!("/en/t/{TOKEN}/card.png")).await;

        assert_eq!(reply.status, 200);
        assert_eq!(reply.header("content-type"), Some("image/png"));
        assert_eq!(reply.outcome, "template-card");
        assert_eq!(stub.template_renders.load(Ordering::Relaxed), 1);
        assert_eq!(stub.renders.load(Ordering::Relaxed), 0);
    }

    #[tokio::test]
    async fn sends_a_template_link_with_no_language_to_the_negotiated_one() {
        let stub = Stub::answering_template(TemplateResult::Ok(Box::new(template())));

        let reply = route(&stub, &config(), "GET", &format!("/t/{TOKEN}"), Some("fr")).await;

        assert_eq!(reply.status, 302);
        assert_eq!(reply.header("location"), Some(&*format!("/fr/t/{TOKEN}")));
        assert_eq!(stub.template_loads.load(Ordering::Relaxed), 0);
    }

    #[tokio::test]
    async fn a_taken_down_template_gets_the_generic_page_and_a_404() {
        let stub = Stub::answering_template(TemplateResult::NotFound);

        let reply = get(&stub, &format!("/fr/t/{TOKEN}")).await;

        assert_eq!(reply.status, 404);
        assert_eq!(reply.outcome, "template-not-found");
        assert!(!reply.text().contains("Chalet Marmotte"));
    }

    #[tokio::test]
    async fn a_failed_template_read_is_transient_rather_than_gone() {
        let stub = Stub::answering_template(TemplateResult::Error);

        let reply = get(&stub, &format!("/fr/t/{TOKEN}")).await;

        assert_eq!(reply.status, 503);
        assert_eq!(reply.outcome, "error");
    }

    #[tokio::test]
    async fn a_template_path_with_no_token_is_not_a_template() {
        let stub = Stub::answering_template(TemplateResult::Ok(Box::new(template())));

        let reply = get(&stub, "/fr/t").await;

        assert_eq!(reply.status, 404);
        assert_eq!(stub.template_loads.load(Ordering::Relaxed), 0);
    }

    #[tokio::test]
    async fn does_not_treat_an_unknown_template_sub_path_as_a_card() {
        let stub = Stub::answering_template(TemplateResult::Ok(Box::new(template())));

        let reply = get(&stub, &format!("/fr/t/{TOKEN}/card.jpg")).await;

        assert_eq!(reply.status, 404);
        assert_eq!(stub.template_renders.load(Ordering::Relaxed), 0);
    }

    #[tokio::test]
    async fn serves_the_card_as_a_png() {
        let stub = Stub::live();

        let reply = get(&stub, &format!("/en/{TOKEN}/card.png")).await;

        assert_eq!(reply.status, 200);
        assert_eq!(reply.header("content-type"), Some("image/png"));
        assert_eq!(reply.header("content-length"), Some("9"));
        assert_eq!(stub.renders.load(Ordering::Relaxed), 1);
    }

    #[tokio::test]
    async fn sends_a_link_with_no_language_to_the_negotiated_one() {
        let stub = Stub::live();

        let reply = route(
            &stub,
            &config(),
            "GET",
            &format!("/{TOKEN}"),
            Some("en-GB,en;q=0.9"),
        )
        .await;

        assert_eq!(reply.status, 302);
        assert_eq!(
            reply.header("location"),
            Some(format!("/en/{TOKEN}").as_str())
        );
        assert_eq!(stub.loads.load(Ordering::Relaxed), 0);
    }

    #[tokio::test]
    async fn keeps_the_card_path_when_it_redirects_for_a_language() {
        let reply = get(&Stub::live(), &format!("/{TOKEN}/card.png")).await;

        assert_eq!(
            reply.header("location"),
            Some(format!("/fr/{TOKEN}/card.png").as_str())
        );
    }

    #[tokio::test]
    async fn does_not_treat_an_unknown_sub_path_as_a_card() {
        let stub = Stub::live();

        let reply = get(&stub, &format!("/en/{TOKEN}/card.jpg")).await;

        assert_eq!(reply.status, 404);
        assert_eq!(stub.renders.load(Ordering::Relaxed), 0);
    }

    #[tokio::test]
    async fn a_path_that_is_not_an_invite_404s_in_english_without_a_detour() {
        let stub = Stub::live();

        for path in ["/wp-admin/setup.php", "/de/whatever", "/favicon.ico"] {
            let reply = get(&stub, path).await;

            assert_ne!(reply.status, 302, "{path} should not redirect");
            assert_eq!(reply.status, 404, "{path}");
            assert!(String::from_utf8_lossy(&reply.body).contains("og-card.png"));
            assert!(String::from_utf8_lossy(&reply.body).contains(r#"<html lang="en">"#));
        }

        assert_eq!(stub.loads.load(Ordering::Relaxed), 0);
    }

    #[tokio::test]
    async fn a_bare_language_goes_to_the_app_rather_than_a_dead_end() {
        // `/en` is not a broken invite, it is somebody who trimmed the URL. The
        // root does the same thing.
        let reply = get(&Stub::live(), "/en").await;

        assert_eq!(reply.status, 302);
        assert_eq!(reply.header("location"), Some("https://app.kikouchou.app"));
    }

    #[tokio::test]
    async fn a_language_in_the_path_still_wins_over_the_fallback() {
        // The previous test is about paths that named no language. One that did
        // keeps it, card and all.
        let reply = get(
            &Stub::answering(LoadResult::Revoked),
            &format!("/fr/{TOKEN}"),
        )
        .await;

        let body = String::from_utf8_lossy(&reply.body);

        assert_eq!(reply.status, 404);
        assert!(body.contains("og-card.fr.png"));
        assert!(body.contains(r#"<html lang="fr">"#));
    }

    #[tokio::test]
    async fn a_dead_invite_gets_the_generic_page_and_the_reason_goes_to_the_log() {
        for result in [
            LoadResult::NotFound,
            LoadResult::Revoked,
            LoadResult::Expired,
            LoadResult::Exhausted,
        ] {
            let expected = result.outcome();

            let reply = get(&Stub::answering(result), &format!("/en/{TOKEN}")).await;

            assert_eq!(reply.status, 404);
            assert_eq!(reply.outcome, expected);
            assert!(reply.text().contains("no longer valid"));
            assert_eq!(reply.header("cache-control"), Some("no-store"));
        }
    }

    #[tokio::test]
    async fn every_dead_reason_gives_the_same_body_byte_for_byte() {
        // A stranger with a guessed token must not learn whether it ever
        // existed, so the four reasons are indistinguishable from outside.
        let mut bodies = Vec::new();
        for result in [
            LoadResult::NotFound,
            LoadResult::Revoked,
            LoadResult::Expired,
            LoadResult::Exhausted,
        ] {
            bodies.push(
                get(&Stub::answering(result), &format!("/en/{TOKEN}"))
                    .await
                    .body,
            );
        }

        assert!(bodies.windows(2).all(|pair| pair[0] == pair[1]));
    }

    #[tokio::test]
    async fn a_failed_read_is_transient_rather_than_gone() {
        // 404 is cached by chat apps. A blip, or a missing grant, must not leave
        // every live link showing "no longer valid" after the service recovers.
        let reply = get(&Stub::answering(LoadResult::Error), &format!("/en/{TOKEN}")).await;

        assert_eq!(reply.status, 503);
        assert_eq!(reply.outcome, "error");
        assert_eq!(reply.header("cache-control"), Some("no-store"));
    }

    #[tokio::test]
    async fn a_failed_read_still_says_nothing_about_the_token() {
        let broken = get(&Stub::answering(LoadResult::Error), &format!("/en/{TOKEN}")).await;
        let dead = get(
            &Stub::answering(LoadResult::NotFound),
            &format!("/en/{TOKEN}"),
        )
        .await;

        assert_eq!(broken.body, dead.body);
    }

    #[test]
    fn decodes_a_path_and_survives_a_broken_escape() {
        assert_eq!(segments_of("/en/a%2Db"), ["en", "a-b"]);
        assert_eq!(segments_of("/en/a%zzb"), ["en", "a%zzb"]);
        assert_eq!(segments_of("///"), Vec::<String>::new());
    }
}
