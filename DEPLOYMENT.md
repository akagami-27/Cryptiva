# Cryptiva deployment guide

## Application and share links

The React workspace is served at `/react`; Express continues to serve the API and the recipient route `/files/shared/:token`. Opening a share requires a signed-in Cryptiva account. The server saves that local share path in the session before redirecting an unauthenticated visitor to `/react/login`, and the existing login handler returns the user to it after successful authentication. The token itself is validated against its stored hash, and the server checks revocation, expiry, ownership, and download limits.

For password-protected shares, the server validates the password and renders an integrity result page. It compares the stored expected SHA-256 with a SHA-256 calculated from the decrypted file bytes. The recipient must then submit the separate Download File form. The download endpoint checks authentication, password-verification session state, current permissions, and integrity again. A share download counts when Node finishes writing the full response; a connection closed before that releases its reservation. MongoDB atomically reserves available slots before sending so concurrent requests cannot exceed the limit while their leases remain valid. Each reservation has a two-minute lease renewed every 40 seconds while the response is active. Expired leases are removed and `activeDownloads` is recomputed on a later attempt. If lease renewal returns false or errors, the server terminates the response and attempts to release the reservation; during a database outage, it cannot guarantee perfect accounting.

The limit counts completed server responses, not proof that the recipient saved the file. There is a crash window: if Node finishes sending the response and crashes before persisting the completion, the reservation eventually expires while `downloadCount` remains unchanged. A later request can then be allowed beyond the configured number of delivered responses. This is the tradeoff of completion-based counting and cannot be resolved from the server after that crash. Share passwords and file paths are not returned to the client.

Deploy the lease-based release to all app replicas together after draining active requests. Older replicas use the previous counter-only reservation logic and must not serve downloads alongside the lease-based release.

File deletion marks metadata as `deleting` before removing the Supabase object, share records, and file metadata in that order. A failure retains a `delete_failed` record with the latest error. Retrying DELETE on that file repeats the idempotent cleanup stages and removes the metadata after success. Upload rollback failures also retain a failed lifecycle record for the same retry path.

Uploads create an `uploading` metadata record before writing the encrypted object, then mark it `active` after storage confirms success. This leaves a recoverable record if the process stops mid-upload. `/files/data` returns only active files and lists unfinished lifecycle records separately under `cleanupRequired`; retry cleanup with DELETE using the returned file ID. Login and share-password attempt limits use a MongoDB-backed store, so counters are shared across sessions and app replicas.

Share URLs are built from `PUBLIC_APP_URL`, which must be the public-facing origin in production. The application does not construct links from Host or forwarded-host headers. Local development can use `http://127.0.0.1:3000`; production requires the exact HTTPS origin, without a path.

Run the unit suite with `npm test`. MongoDB reservation integration tests run when `MONGODB_TEST_URI` is set; each test uses a uniquely named database and drops that test database during cleanup. Use a dedicated test MongoDB account/cluster with permission to create and drop databases for this variable. Without it, the integration tests are reported as skipped.

## Storage, sessions, and secrets

Uploaded encrypted objects are stored in the configured private Supabase Storage bucket, so replicas do not depend on container-local upload storage. MongoDB Atlas is retained for application records and shared Express sessions. Authentication is granted by the `cryptiva.auth` JWT cookie (HS256, issuer `cryptiva`, audience `cryptiva-web`); the HttpOnly, SameSite=Lax cookie is Secure in production and expires after `JWT_TTL_SECONDS` (900 seconds by default). Protected routes verify its signature, expiry, account status, and the user's current `authTokenVersion`. Logout increments that version, revoking all existing access tokens, then destroys the Express session and clears both cookies. The session remains for CSRF and temporary share-password/return-path state, not as an alternate authentication credential. State-changing requests continue to require the session-bound CSRF token. There is no refresh-token flow; after the access token expires, users sign in again.

Copy `.env.example` to `.env` for local work and supply these values. Never commit `.env` or put secret values in Compose files or Kubernetes manifests.

- `MONGODB_URI`: MongoDB Atlas connection string for the application database.
- `SESSION_SECRET`: random secret of at least 32 characters.
- `JWT_SECRET`: separate random secret of at least 32 bytes used only to sign authentication JWTs.
- `JWT_TTL_SECONDS`: access-token lifetime in seconds (300–3600; default 900).
- `MASTER_ENCRYPTION_KEY`: stable base64 encoded 32 byte key; changing it prevents decryption of existing data.
- `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_BUCKET`: Supabase project and private storage bucket settings.
- `PUBLIC_APP_URL`: local `http://127.0.0.1:3000`; production exact HTTPS origin.
- `NODE_ENV`, `PORT`: use `production` and `3000` in the production container.
- `CLAMDSCAN_PATH`, `CLAMAV_HOST`, `CLAMAV_PORT`, `CLAMAV_CONFIG_PATH`: ClamD client binary and private daemon connection settings. The application streams file contents to the ClamAV sidecar.
- `VITE_API_PROXY_TARGET`: optional local Vite proxy target; defaults to `http://127.0.0.1:3000`.

Generate independent random values with a password manager or secrets manager, then enter them directly into the local `.env` file or the deployment secret store. Do not echo secret values into terminal output, source control, or logs. Keep `SESSION_SECRET`, `MASTER_ENCRYPTION_KEY`, and `JWT_SECRET` separate.

## Run locally

For the Express server plus Vite React development server:

```powershell
Copy-Item .env.example .env
# Edit .env with Atlas, Supabase, encryption, session, and JWT values.
npm start
```

In a second terminal:

```powershell
npm --prefix client run dev
```

Open `http://127.0.0.1:5173/react`. The Vite proxy forwards API requests to Express and retains the same-origin session and JWT cookies. Set `VITE_API_PROXY_TARGET` if the backend runs elsewhere.

To run the integrated container locally, configure `.env` with valid service credentials and run:

```sh
docker compose up --build
```

Then open `http://127.0.0.1:3000/react`. Compose exposes only the application HTTP port; the ClamAV daemon port remains private to the Compose network, while Atlas and Supabase remain external. The official ClamAV sidecar runs `clamd` and the FreshClam updater; its health check gates application startup. Both containers need outbound access to the ClamAV mirrors for definition updates.

## Kubernetes preparation

The supplied manifests include a single-replica Deployment with an application container and ClamAV sidecar, ClusterIP Service, health probes, ConfigMap, and TLS Ingress. The app trusts one ingress proxy hop, uses secure cookies in production, stores sessions in MongoDB, and reads/writes file objects in shared Supabase Storage. No database or storage service is exposed by the manifests.

Before applying them:

1. Build and publish the Docker image to the approved Harbor project, then replace the image name and immutable tag in `k8s/overlays/production/kustomization.yaml`.
2. Confirm the public HTTPS host is `cryptiva.smolelab.com` and matches `PUBLIC_APP_URL` in `k8s/base/configmap.yaml` and `k8s/base/ingress.yaml`.
3. Confirm the existing `letsencrypt-prod` ClusterIssuer can issue `cryptiva-tls` for the configured host and that its challenge works with the Cloudflare Tunnel routing.
4. Create the `cryptiva-secrets` Kubernetes Secret from the ignored `.env.k8s-secret` file using the commands in `k8s/README.md`. Do not commit Secret values. `SUPABASE_BUCKET` and `JWT_TTL_SECONDS` are non-secret configuration settings.
5. Confirm cluster egress to Atlas, Supabase, and ClamAV mirrors, and confirm Atlas permits connections from the cluster.
6. Render and review `kubectl kustomize k8s/overlays/production`, then use `kubectl apply -k k8s/overlays/production` only after authorization and prerequisites are confirmed. Check rollout and pod readiness.

Example commands after replacing the Harbor placeholder, creating the application Secret, and confirming the TLS issuer:

```sh
docker build -t harbor.example.invalid/replace-project/cryptiva:REPLACE_WITH_IMMUTABLE_TAG .
docker push harbor.example.invalid/replace-project/cryptiva:REPLACE_WITH_IMMUTABLE_TAG
kubectl kustomize k8s/overlays/production
kubectl apply -k k8s/overlays/production
kubectl rollout status deployment/cryptiva --namespace=cryptiva
```

These are operator-run examples only. Replace the `.invalid` registry and tag consistently in the build/push commands and `k8s/overlays/production/kustomization.yaml` before use.

The manifests have not been applied to a Kubernetes cluster as part of this work. A real domain, DNS, ingress controller, TLS provisioning, Atlas network access, Supabase credentials, and image registry access are still required before deployment.

## Manual integration checks

With a local account, an uploaded file, and reachable Atlas/Supabase services, verify login and registration, then create a password-protected share. Open the link signed out and confirm it sends you to React login; after a successful login, confirm it returns to the same link. Confirm a wrong password stays on the password form and a correct password opens the integrity page. Refreshing the integrity page or retrieving the hash must not change the download count. Submit Download File and confirm the file is delivered and the count advances once. Also check invalid, expired, revoked, and exhausted links, and confirm another user's session cannot access private file endpoints.

These checks need real application data and external services. Build and static checks can be run locally, but no successful Docker build or Kubernetes deployment should be inferred without running them in the corresponding environment.
