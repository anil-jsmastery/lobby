# Backblaze B2: notes for Lobby

Read from backblaze.com/docs, /apidocs and backblaze-labs on 2026-12-11. "Check" means the docs leave it unclear: test before relying on it. Keep each Check until it has been tested.

## Decisions (2026-12-11)
- The pass rules in CLAUDE.md stay as they are. Look & add keeps `writeFiles`, including hide and overwrite.
- Hiding counts as not deleting. Hidden files are kept 30 days so a team member can restore them, and the UI says so. Any team member can hide and restore, like the trash in any drive; only pass actions are admin-only.
- Hides an agent makes through the MCP server don't show in the drive until event notifications arrive (step 10).
- Step 8 tests whether `s3_delete_object` works with only `writeFiles`, and whether the MCP needs `listAllBucketNames` for a Look pass. Step 9 tested Void: it is instant (see Application keys).

## SDK: `@backblaze-labs/b2-sdk`
- Official, "incubating in Backblaze Labs", pre-1.0 (reference shows v0.7.0); 0.4.0 had breaking type changes. Node 22.3+. No runtime deps.
- `new B2Client({ applicationKeyId, applicationKey })`, then `await client.authorize()` before any call. Env: `B2_APPLICATION_KEY_ID`, `B2_APPLICATION_KEY`.
- Keys: `client.createKey({ keyName, capabilities, bucketIds, namePrefix, validDurationInSeconds })`, `client.deleteKey(id)`, `client.listKeys()`.
- Files: `client.getBucket(name)` (returns `null` if missing), `bucket.listFileNames({ prefix })`, `bucket.upload({ fileName, source, contentType })`.
- Subpaths: `/s3` (presign helpers), `/notifications` (webhooks), `/simulator` (fake B2 for tests), `/raw`, `/errors`.

## MCP server: `@backblaze-labs/b2-mcp`
- Official, also incubating. Run with `npx -y @backblaze-labs/b2-mcp`. Node `^22.22.2 || ^24 || ^26`. Env: `B2_APPLICATION_KEY_ID`, `B2_APPLICATION_KEY`, optional `B2_REGION`.
- Transports: stdio (default) or Streamable HTTP. 40 tools: `b2_*` native (keys, buckets, notifications, retention), `s3_*` data plane (put/get/delete/copy/list/multipart/presign), 4 analytics.
- Tools are registered by the key's capabilities, so a pass key only sees what it can use. The key is the boundary, not the server.
- `B2_DESTRUCTIVE_POLICY`: `confirm` (stdio default) | `elicit` | `block` (HTTP default) | `allow`. This is set by whoever runs the server, not by us.
- Inline `s3_put_object`/`s3_get_object` cap at 1 MiB; bigger files go through presigned URLs the server mints.
- Check (step 8): which tools a Look key (`listBuckets, listFiles, readFiles`) actually exposes, and whether startup needs `listAllBucketNames`.
- Read in the 0.2.3 source (2026-12-14), not yet tested live: nothing in the package uses `listAllBucketNames`. Startup only authorizes and registers tools from the key's `allowed.capabilities`; buckets are listed only when a tool or resource asks, and `b2_list_buckets` is auto-scoped to the key's allowed bucket. So a Look pass shouldn't need it. Keep the Check until step 8 runs it.
- 0.2.3 has no env var or setting for a default bucket or prefix (`B2_FILE_ROOT` is a local disk folder). Its `b2://capabilities` resource lists capabilities but not the key's `namePrefix`, and its instructions say to look for a missing capability when a call fails. Seen 2026-12-14: a Look agent listed without the prefix, got 403 "not entitled", and decided it lacked `listFiles`. So the Pass issued dialog gives a "first message for the agent" with the bucket and prefix.
- In 0.2.3's tool map, `s3_delete_object` and `s3_delete_objects` register only with `deleteFiles`, so a Look & add pass doesn't get them. Whether Backblaze accepts a versionless S3 `DeleteObject` with only `writeFiles` (other S3 clients) is still the step 8 Check below.

## Buckets
- Bucket names are globally unique across all Backblaze accounts: 6–63 characters, letters, digits and `-`, and not starting with `b2-`. Ours needs random characters, e.g. `lobby-files-7k2q9x`. Max 100 buckets per account.
- Ours: `lobby-drive-…`, private, Object Lock on, 7-day governance default retention, made by `npm run b2:setup` (`scripts/b2-setup.ts`).
- Tested: `b2_create_bucket` rejects `defaultRetention` ("unknown field") though the SDK types allow it; set it with `bucket.update` after creating.

## Application keys (what a pass is)
- `b2_create_key`: `capabilities` (required), `keyName` (≤100 chars, letters/digits/`-`), `bucketIds`, `namePrefix`, `validDurationInSeconds` (positive, < 1000 days). The secret `applicationKey` is returned only once.
- `bucketIds` restricts to our bucket; `namePrefix` restricts every read, write and list to names starting with it. Without `bucketIds` the prefix applies to all buckets, so always send both.
- A prefix-restricted key must pass a matching or narrower `prefix` when listing, or the list is denied.
- Use `teams/{team}/{folder}/` with the trailing slash, or `teams/t/docs` would also match `teams/t/docs-old/`.
- Auth tokens last 24h. An expired key can't mint new tokens.
- Tested (2026-12-14, against a running agent): after Void (`b2_delete_key`), the agent's next list call failed with 403 `InvalidAccessKeyId`. A token issued before the delete stops working at once, so Void is instant.
- Check: whether a token issued before a key *expires* keeps working until its own 24h end. Only deletion was tested.

Capabilities we use:
- `listBuckets`: `b2_list_buckets`. A bucket-restricted key must name the bucket in the request.
- `listFiles`: `b2_list_file_names`, `b2_list_file_versions`, `b2_list_unfinished_large_files`.
- `readFiles`: `b2_download_file_by_id`, `b2_download_file_by_name`, `b2_get_file_info`.

Everything `writeFiles` allows:
- `b2_get_upload_url`, `b2_upload_file`, and the whole large-file flow: `b2_start_large_file`, `b2_get_upload_part_url`, `b2_upload_part`, `b2_list_parts`, `b2_finish_large_file`, `b2_cancel_large_file`.
- **`b2_hide_file`**: a Look & add agent can hide any file in its folder. Hiding is not deleting (see below), but to the team the file disappears.
- **Overwrite**: uploading to an existing name makes a new current version, and the old one becomes a hidden older version. Agents can replace files, not only add them.
- Check (step 8): whether S3 `DeleteObject` without a version ID (the MCP `s3_delete_object`) works with `writeFiles` alone by writing a hide marker.
- Check: whether `b2_copy_file` / S3 `CopyObject` needs `writeFiles`, and whether it also needs `readFiles` on the source.
- Check: whether an upload that sets retention or legal hold, without those capabilities, is rejected or ignored.

Tested: a key with `writeKeys` can create a key with capabilities it doesn't have itself, such as `bypassGovernance`. So lobby-server, which manages pass keys, could create a key that gets around governance-mode Object Lock. Decision (2026-12-11): keep governance mode, since agents never get the server key. `createPassKey` in `lib/pass-key.ts` is the only app code that calls `createKey`, with capabilities only from `ACCESS` in `lib/pass-rules.ts`. ESLint enforces this (`no-restricted-syntax`); `scripts/b2-setup.ts` is the only exception (master key, run by hand). Keys with `listKeys`/`writeKeys`/`deleteKeys` can't be limited to one bucket.

Never granted: `deleteFiles` (`b2_delete_file_version`, permanent), `shareFiles` (`b2_get_download_authorization`), `bypassGovernance`, and any key, bucket, retention or notification capability.

## Hide vs delete, Object Lock
- Hide adds a version with action `hide`; download by name returns 404. Older versions stay, can be read by file ID and are still billed. Undo a hide by deleting the hide marker (our server key, `deleteFiles`).
- `b2_delete_file_version` removes one version for good. Needs `deleteFiles`.
- Lifecycle rules: `daysFromHidingToDeleting` turns a hide or an overwrite into a real delete after that many days. The default keeps all versions. Set (decision above) on the whole bucket: `{ fileNamePrefix: '', daysFromHidingToDeleting: 30 }`. Overwritten older versions are also deleted after 30 days. Rules run once a day, so a deletion can land up to a day late.
- Object Lock: can be enabled on an existing bucket but never turned off. Governance mode can be overridden with `bypassGovernance`; compliance mode can't be shortened. Retention is 1–3000 days. Locked versions can't be deleted (401 `access_denied`).
- Check: the docs say default bucket retention needs Object Lock "when you create a bucket", which contradicts enabling it later.
- Check: whether a locked file can still be hidden. Object Lock is not shown to block hiding.
- Restore (`restoreObject` in `lib/storage.ts`): delete the hide marker(s) above the newest real version. If Backblaze answers `access_denied` (a locked hide marker), copy that version back with `b2_copy_file` as the new current one instead. If no real version is left, the lifecycle rule has removed it and it can't be restored.
- Check: whether a hide marker gets the bucket's default retention (which would make the copy fallback the normal path), and whether `b2_copy_file` with Object Lock needs anything an upload doesn't.

## Presigned links and CORS
- `/s3`: `presignS3GetObjectUrl({ ...creds, bucketName, fileName, expiresIn })` and `presignS3PutObjectUrl({ ..., contentType, expiresIn })`. They sign locally on the server, and the browser gets only the URL. Region comes from `s3.<region>.backblazeb2.com`.
- Native downloads: `b2_get_download_authorization` (`shareFiles`, `fileNamePrefix`, 1s–604800s) gives a token for `?Authorization=` on `b2_download_file_by_name` only. Browsers strip the Authorization header on CORS requests, so it must go in the query.
- Browser uploads: presigned S3 PUT. Presigned `POST` (form policies) is not supported. `b2_get_upload_url` can't be called from the browser, and its token allows "any path in the bucket", so don't give that token to the browser.
- SDK: presigned URLs last at most 604800s (7 days). We use 15 minutes for uploads and downloads (`lib/storage.ts`).
- Tested (2026-12-11): with Object Lock on, a presigned PUT without `Content-MD5` or `x-amz-checksum-*` is refused (400). `x-amz-checksum-*` must be signed, and the SDK's presign helpers can't sign it. An unsigned `Content-MD5` works, and B2 checks it (wrong hash: 400). The browser computes it with `spark-md5`, and CORS allows `content-md5`.
- Tested: a signed `contentLength` is enforced (a different body length: 403). The GET link's `responseContentDisposition` comes back as the response header.
- Check: the single PUT size limit (we cap at 5 GB), and whether a presigned PUT enforces Content-Type.
- Tested (2026-12-14): a presigned download link an agent made from its pass key before Void failed after Void with "The key … is not valid". Void also stops links the agent already made.
- CORS: set it with native `corsRules` (b2_update_bucket) or S3 `PutBucketCors`, not both. Native rules aren't visible through S3. Up to 100 rules; the first match wins. Fields: `corsRuleName`, `allowedOrigins`, `allowedOperations` (`s3_put_object`, `s3_get_object`, `s3_head_object`, `b2_download_file_by_name`, …), `allowedHeaders`, `exposeHeaders`, `maxAgeSeconds` ≤ 86400.
- Tested: B2 accepts `s3_put` (the SDK's `CORS_ALLOWED_OPERATIONS`: `s3_get`, `s3_put`, `s3_head`, `s3_delete`, plus `b2_*`; `s3_post` is rejected).
- Check: how long CORS changes take to apply, and the headers a presigned PUT preflight needs (likely `content-type`; expose `ETag`).

## Event notifications
Read from backblaze.com/docs and /apidocs on 2026-12-14. The docs contradict each other in places; those are Checks.

- Rules: `bucket.setNotificationRules([...])` **replaces every rule on the bucket**, so read them first and keep the others. Needs `writeBucketNotifications` (`readBucketNotifications` to read). Max 25 rules per bucket.
- Rule name: 6–63 letters, digits and `-`, not starting with `b2-`, unique in the bucket. Ours: `lobby-file-events`, prefix `teams/`.
- URL: must be `https://` and not a Backblaze host. Ours: `https://$RAILWAY_PUBLIC_DOMAIN/api/b2/events`, set by `instrumentation.ts` when the server starts (`ensureBucketRule` in `lib/bucket-rule.ts`, which does nothing if the rule is already right).
- Signing secret: optional, exactly 32 alphanumeric characters; without it deliveries are unsigned. Ours is worked out from `B2_SERVER_KEY` (HMAC, 32 hex characters), so there's no extra env var.
- Event types: wildcard `*` only in the last part. One rule can mix categories, but the same type can't appear twice in a rule (`event_type_overlap`) or in two rules with overlapping prefixes (`prefix_overlap`). We ask for `b2:ObjectCreated:*` (Upload, MultipartUpload, Copy, Replica, MultipartReplica), `b2:HideMarkerCreated:*` and `b2:ObjectDeleted:*` (Delete, LifecycleRule).
- Check: the docs name the hide event `b2:HideMarkerCreated:Hide`; the SDK's `EventType` says `b2:ObjectCreated:Hide`. We accept both. Which one the API accepts shows when the rule is set.
- Delivery: at-least-once, so dedupe on `eventId` (table `bucket_events`). Backblaze times out after 3 seconds and retries if it doesn't get a 200. Retry count and backoff aren't stated. A rule can be suspended "based on operational policies"; a suspended rule can only be deleted and added again. Each delivery is a Class D transaction.
- `maxEventsPerBatch` is 1–50, default 1. Iterate `events[]` anyway.
- Headers: `X-Bz-Event-Notification-Signature: v1=<hex HMAC-SHA256 of the raw body>`, `User-Agent: B2/EventNotifications`. No timestamp header.
- Payload fields: `accountId`, `bucketId`, `bucketName`, `eventId`, `eventTimestamp` (ms), `eventType`, `eventVersion`, `matchedRuleName`, `objectName`, `objectSize` (0 for hide markers), `objectVersionId`.
- The event doesn't say which key wrote the file. Lobby tells them apart: a person's upload is recorded in `pending_uploads` when its link is made; any other write in a folder is put down to the agent whose Look & add pass covered it then; deletes can only come from our server key, the lifecycle rule, or someone in Backblaze directly.
- Lobby's own hide and restore keep the file's row locked while they call Backblaze, so their events wait and then find nothing to do.
- Test events (`b2:TestEvent`): the docs describe the web console's "Test Rule" button. Not stated whether setting a rule through the API sends one.
- Check: test event signing: one doc says the rule's secret, another says a dummy key. The webhook logs either way ("received and verified" or "turned away … (a test event)").
- Tested (2026-12-14, first deploy): our account doesn't have event notifications. `b2_set_bucket_notification_rules` answers 400 "API not enabled". The docs say to "contact the Support team to request access". Until then no events arrive; the drive and Lobby's own logbook entries work as before. Once access is on, the next deploy or restart sets the rule.
