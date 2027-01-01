import { HttpStatus, VersioningType } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { toNodeHandler } from 'better-auth/node';
import {
  json,
  text,
  type NextFunction,
  type Request,
  type RequestHandler,
  type Response,
} from 'express';
import helmet from 'helmet';

import { AUTH_INSTANCE, type AuthInstance } from './common/auth/better-auth';
import {
  BODYLESS_ORG_ROUTE,
  DEFAULT_JSON_LIMIT,
  DEFAULT_JSON_LIMIT_BYTES,
  ORG_SCOPED_JSON_LIMIT,
  ORG_SCOPED_PATH_PREFIX,
} from './common/http/body-limits';
import { tagBodyParserErrors } from './common/http/body-parser-errors';
import { AppConfigService } from './config/app-config.service';

/**
 * Whether a request PRESENTS credentials — presence only, never validity. Better Auth names its
 * session cookie `<cookiePrefix>.session_token` (`better-auth.ts`, `cookiePrefix: 'schedulepoint'`),
 * with a `__Secure-` prefix in production, so a substring match covers both. `AuthenticationGuard`
 * stays the authority on whether the credential is good; this only decides which size cap a request
 * is read under, before any guard has run.
 */
function presentsCredentials(req: Request): boolean {
  return (
    req.headers.authorization !== undefined ||
    (req.headers.cookie ?? '').includes('schedulepoint.session_token')
  );
}

/**
 * Bounds the body Better Auth is about to read (TECH_DEBT #416). better-call's node adapter is
 * called with no `bodySizeLimit` (`better-auth/dist/integrations/node.mjs` →
 * `better-call/dist/node.mjs:3-8`), so with no limit `get_raw_body` trusts `Content-Length` as the
 * ceiling and, with none (chunked transfer, `NaN`), `size > NaN` is never true
 * (`better-call/dist/adapters/node/request.mjs:47-99`): an anonymous body was unbounded.
 *
 * **It reads only the two cases that need it, so an ordinary sign-up is untouched.** A request that
 * declares a `Content-Length` within the cap is already bounded by that framing and goes straight
 * to Better Auth as a raw stream, exactly as before — this is deliberate, because an earlier
 * attempt that put a parser in front of every auth request broke the base journeys' sign-up in
 * Firefox on CI for a reason nobody found (docs/DECISIONS.md, 2026-09-30). The two cases read
 * here are a declared length OVER the cap (refused up front, nothing buffered) and chunked transfer
 * with no length (read up to the cap). `text` with every type accepted leaves `req.body` a string,
 * which better-call passes through verbatim (`request.mjs:102-121`); a failure goes to the same
 * error handler as the JSON parsers', so it answers the fixed-message 413 rather than parser text.
 */
const authTextReader = text({ type: () => true, limit: DEFAULT_JSON_LIMIT });
export const boundAuthBody: RequestHandler = (req, res, next) => {
  const declared = req.headers['content-length'];
  const chunked = declared === undefined && req.headers['transfer-encoding'] !== undefined;
  // `!(x <= cap)` rather than `x > cap`, so an unparseable length is read (and refused) too.
  const oversize = declared !== undefined && !(Number(declared) <= DEFAULT_JSON_LIMIT_BYTES);
  if (chunked || oversize) {
    authTextReader(req, res, next);
  } else {
    next();
  }
};

/**
 * 303 to `{page}#token=…`, or to `{page}?error=INVALID_TOKEN` when there is no usable token. The two
 * legacy-link shadows share it (TECH_DEBT #88, #537): the token was already in the inbound request
 * line, so the redirect adds no exposure, and the fragment it lands in is never sent onward.
 * `no-store` keeps the `Location` out of shared caches; `no-referrer` keeps it out of any later hop.
 */
function fragmentRedirect(res: Response, page: string, token: unknown): void {
  const usable = typeof token === 'string' && token !== '' && token.length <= 2048;
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.redirect(
    HttpStatus.SEE_OTHER,
    usable ? `${page}#token=${encodeURIComponent(token)}` : `${page}?error=INVALID_TOKEN`,
  );
}

/**
 * Applies the HTTP-layer wiring shared by production bootstrap (`main.ts`) and
 * the e2e tests, so both exercise identical middleware ordering.
 *
 * The Better Auth handler is mounted on the raw Express instance with a RegExp
 * route: this preserves the full request URL (a path-prefixed `app.use` would
 * strip `/api/auth`, breaking Better Auth's internal routing) and runs BEFORE
 * the JSON body parser so the handler receives the raw request body. It
 * terminates the response, so the parsers below never see auth requests; their 64 KB cap reaches
 * it through {@link boundAuthBody} instead.
 *
 * Requires the app to be created with `{ bodyParser: false }` (parsers are added
 * here, after the auth handler).
 */
export function configureHttpApp(app: NestExpressApplication): void {
  const config = app.get(AppConfigService);

  // Trust the configured reverse-proxy hops so `req.ip` resolves the real client IP from
  // `X-Forwarded-For` instead of collapsing every request onto the proxy's address. Nest's
  // global `ThrottlerGuard` keys its per-IP buckets on `req.ip`; without this, behind a proxy
  // the per-client rate limit (notably the tighter guest-surface limit, ADR-0051 §6) degrades
  // into one shared global bucket. Set only when proxies are declared (production); left off in
  // dev/test where there is no proxy — mirroring the Better Auth `trustedProxies` wiring, which
  // reads the same `TRUSTED_PROXY_IPS` config.
  const trustedProxies = config.trustedProxyIps;
  if (trustedProxies.length > 0) {
    app.set('trust proxy', trustedProxies);
  }

  app.use(helmet());
  app.enableCors({
    origin: config.corsOrigins,
    credentials: true,
    // Expose the file-download headers so a cross-origin browser fetch can read them. `Content-Disposition`
    // carries the download filename and `X-Interchange-Report` the interchange report for a file response
    // (schedule-interchange export, ADR-0050 M4a) — both are non-simple headers a browser hides unless
    // exposed. Additive: absent for every JSON response.
    exposedHeaders: [
      'Content-Disposition',
      'X-Interchange-Report',
      'X-Interchange-Report-Findings',
    ],
  });

  const auth = app.get<AuthInstance>(AUTH_INSTANCE);
  const express = app.getHttpAdapter().getInstance();
  // **Shadows Better Auth's `GET /verify-email`, which verifies on arrival** (TECH_DEBT #88). Emails
  // sent before the confirm page existed still carry that URL for up to an hour, and a mail scanner
  // that fetches one would verify the address on the recipient's behalf. This answers instead with a
  // redirect to the page that confirms on a press, and never verifies. It is registered BEFORE the
  // Better Auth mount because Express matches in registration order; `.get` also answers `HEAD`. The
  // token was already in this request line, so the redirect adds no exposure — and the fragment it
  // lands in is never sent onward. The confirm POST calls the auth handler directly, so this does
  // not shadow it.
  const verifyPage = `${config.appUrl}/verify-email`;
  express.get('/api/auth/verify-email', (req: Request, res: Response) => {
    fragmentRedirect(res, verifyPage, req.query.token);
  });
  // **Shadows Better Auth's `GET /reset-password/:token` for a related reason**
  // (TECH_DEBT #537). That route checks the token and redirects to `?token=…`, putting a live token
  // in the onward request line of every proxy; the emailed link now carries it in a fragment, and
  // links sent before that change still hit this path for up to an hour. This answers with the
  // fragment redirect and does **no token lookup** — so it is no validity oracle and costs no
  // database read per GET (`password.mjs:92-128` does one). A bad token is learned on the POST. The
  // target is `config.appUrl` only, so `callbackURL` is ignored and the route cannot be steered. The
  // POST `/reset-password` has no `:token` segment and is untouched.
  const resetPage = `${config.appUrl}/reset-password`;
  express.get('/api/auth/reset-password/:token', (req: Request, res: Response) => {
    fragmentRedirect(res, resetPage, req.params.token);
  });
  // A malformed percent-escape makes Express's param decode throw before the handler runs, which
  // would answer a default 400 page. An undecodable token is an unusable one, so it takes the same
  // error redirect. Scoped to this path and to the two methods the route answers.
  express.use(
    '/api/auth/reset-password',
    (err: unknown, req: Request, res: Response, next: NextFunction) => {
      if (err instanceof URIError && (req.method === 'GET' || req.method === 'HEAD')) {
        fragmentRedirect(res, resetPage, undefined);
        return;
      }
      next(err);
    },
  );
  express.all(/^\/api\/auth(?:\/|$)/, boundAuthBody, toNodeHandler(auth));

  // **The extra two types are not decoration: without them the CSP sink records nothing.** A
  // browser posts a violation report as `application/csp-report` (the legacy `report-uri`
  // mechanism) or `application/reports+json` (the Reporting API) — never `application/json`. With
  // the default registration the body arrived unparsed, the normaliser saw `undefined`, and the
  // endpoint answered its usual 204, so the failure was invisible from outside.
  //
  // It was invisible from inside too, which is the part worth remembering: `csp-report.e2e-spec.ts`
  // passed throughout because supertest's `.send(obj)` sets `application/json`, a type no browser
  // sends here. A test whose client differs from the real one in the one respect that matters is
  // green and worthless. Found by the schema review, not by the suite.
  //
  // A body cap belongs here too — these arrive on an unauthenticated route.
  const jsonTypes = ['application/json', 'application/csp-report', 'application/reports+json'];

  // **The cap is decided by path and by whether credentials are presented, because the parser runs
  // before any guard.** Four batch DTOs accept `@ArrayMaxSize(2000)` rows (positions, placements,
  // parents, bulk-delete); a 2,000-row placements body is 292-356 KB measured (a row is ~146-178
  // bytes with every field set), so 64 KB made the documented ceiling unreachable and a large
  // `parents` batch died in the parser (TECH_DEBT #407).
  //
  // The larger limit applies only under the org-scoped prefix (no `@Public()` handler lives there —
  // pinned by `public-routes-census.structural.spec.ts`) AND only when the request carries a session
  // cookie or an Authorization header. That bounds what an anonymous caller can make the process
  // buffer to 64 KB on every route, `/api/auth/*` included; it does NOT make the large cap safe against a caller who merely
  // sends a junk cookie, because the parser precedes the guard and cannot validate one. That residue
  // is one 512 KB buffer per in-flight request from a caller who then gets a 401.
  //
  // **JSON is the only body format parsed here.** `/api/auth/*` is mounted above these parsers and
  // reads its own bodies, but is held to the same 64 KB by `boundAuthBody` (TECH_DEBT #416). A `urlencoded` parser used to be mounted
  // after these with no `limit`, so body-parser's 100 KB default applied on every route beside a
  // comment promising 64 (TECH_DEBT #415); no route reads a form body, so it was removed rather
  // than capped. A form-encoded body now reaches its handler unparsed (`req.body` undefined).
  // Multipart is multer's, capped per route.
  //
  // The organisation export (`/:orgSlug/export`) reads no body, so it keeps the 64 KB default
  // (`BODYLESS_ORG_ROUTE`).
  //
  // Mounted first: body-parser skips a request an earlier parser already read
  // (`body-parser/lib/read.js:42-46`, `onFinished.isFinished(req)`), so the global 64 KB parser
  // below never sees a body the large one handled.
  const orgScopedJson = json({ type: jsonTypes, limit: ORG_SCOPED_JSON_LIMIT });
  const orgScoped: RequestHandler = (req, res, next) => {
    if (presentsCredentials(req) && !BODYLESS_ORG_ROUTE.test(req.path)) {
      orgScopedJson(req, res, next);
    } else {
      next();
    }
  };
  app.use(ORG_SCOPED_PATH_PREFIX, orgScoped);
  app.use(json({ type: jsonTypes, limit: DEFAULT_JSON_LIMIT }));
  // An error handler, so the exception filter can tell a parser's failure from any other error. It
  // sees an org-scoped parser's error too, because Express skips the plain layer above when passing
  // one. Only failing requests reach it (`common/http/body-parser-errors.ts`).
  app.use(tagBodyParserErrors);

  // All Nest routes under /api, URI-versioned (/api/v1/...).
  app.setGlobalPrefix('api');
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
}
