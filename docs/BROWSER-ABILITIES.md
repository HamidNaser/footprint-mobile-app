# Mobile app in the phone browser: abilities and checks

Feature 076. The mobile app's browser build (`npm run build:web`) is served from the website's
bucket under the prefix `__phone/` and runs at `https://aqrava.com`. This file records what was
checked about it. Later sections (what the browser cannot do) are added by later tasks.

## Backend preflight (CORS) check, T009

**Date:** 2026-12-24. **Method:** plain `curl`, read-only (an `OPTIONS` preflight; no AWS command,
nothing changed). **Result: the Aqrava origin is allowed.**

```bash
curl -i -X OPTIONS https://api.aqrava.com/api/auth/login \
  -H "Origin: https://aqrava.com" \
  -H "Access-Control-Request-Method: POST" \
  -H "Access-Control-Request-Headers: authorization,content-type"
```

Answer: `HTTP/1.1 204 No Content` with

```
Access-Control-Allow-Origin: https://aqrava.com
Access-Control-Allow-Credentials: true
Access-Control-Allow-Methods: POST
Access-Control-Allow-Headers: authorization,content-type
Vary: Origin
```

Also checked with `Access-Control-Request-Method` of `GET`, `PUT`, `PATCH` and `DELETE` against
`/api/journal` with the extra header `x-device-id`: each answered 204, allowed `https://aqrava.com`
and echoed the requested method and headers. The same preflight from `Origin: https://evil.example`
returned no `Access-Control-Allow-Origin`, so the allowance is for the Aqrava origin only.

Conclusion: the phone version, served from `https://aqrava.com`, can call the backend the same way
the website does. Not covered here: the real (non-preflight) responses carrying the CORS headers
for every endpoint, which is exercised end to end when the build is tried on a phone.
