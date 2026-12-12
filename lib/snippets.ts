// Pure: builds copy-paste snippets for the /api quickstart.

export type Flow = 'multipart' | 'upload';

export type SnippetOpts = {
  base: string;
  presetId: string;
  mode: string;
  targetLufs: number;
  flow: Flow;
};

export function buildSnippets(o: SnippetOpts): { curl: string; node: string; python: string } {
  const { base, presetId, mode, targetLufs, flow } = o;
  const T = String(targetLufs);

  if (flow === 'multipart') {
    return {
      curl: `curl -X POST "${base}/api/v1/masters" \\
  -H "Authorization: Bearer $BWB_API_KEY" \\
  -H "Idempotency-Key: $(uuidgen)" \\
  -F "file=@input.wav" \\
  -F "preset=${presetId}" \\
  -F "mode=${mode}" \\
  -F "targetLufs=${T}"

# Poll until status is "done", then fetch the WAV
curl "${base}/api/v1/masters/<id>" -H "Authorization: Bearer $BWB_API_KEY"
curl -L "${base}/api/v1/masters/<id>/audio" -H "Authorization: Bearer $BWB_API_KEY" -o mastered.wav`,
      node: `// Node 20+ (server-side only; never ship the key to a browser)
import { readFile } from 'node:fs/promises';

const BASE = '${base}';
const KEY = process.env.BWB_API_KEY!;

const form = new FormData();
form.append('file', new Blob([await readFile('input.wav')], { type: 'audio/wav' }), 'input.wav');
form.append('preset', '${presetId}');
form.append('mode', '${mode}');
form.append('targetLufs', '${T}');

const res = await fetch(\`\${BASE}/api/v1/masters\`, {
  method: 'POST',
  headers: { Authorization: \`Bearer \${KEY}\`, 'Idempotency-Key': crypto.randomUUID() },
  body: form,
});
const job = await res.json(); // 202 -> { id, status: 'processing' }`,
      python: `import os, uuid, requests

BASE = "${base}"
HEADERS = {"Authorization": f"Bearer {os.environ['BWB_API_KEY']}", "Idempotency-Key": str(uuid.uuid4())}

with open("input.wav", "rb") as f:
    res = requests.post(
        f"{BASE}/api/v1/masters",
        headers=HEADERS,
        files={"file": ("input.wav", f, "audio/wav")},
        data={"preset": "${presetId}", "mode": "${mode}", "targetLufs": "${T}"},
    )
res.raise_for_status()
job = res.json()  # 202 -> status "processing"`,
    };
  }

  return {
    curl: `# 1. Mint an upload (files over 4 MB, up to 50 MB)
curl -X POST "${base}/api/v1/uploads" \\
  -H "Authorization: Bearer $BWB_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"filename":"input.wav","bytes":12345678}'

# 2. PUT the file to the returned signedUrl
curl -X PUT "<signedUrl>" -H "Content-Type: audio/wav" --data-binary @input.wav

# 3. Create the master from the uploadId
curl -X POST "${base}/api/v1/masters" \\
  -H "Authorization: Bearer $BWB_API_KEY" \\
  -H "Idempotency-Key: $(uuidgen)" \\
  -H "Content-Type: application/json" \\
  -d '{"uploadId":"<uploadId>","preset":"${presetId}","mode":"${mode}","targetLufs":${T}}'`,
    node: `import { readFile } from 'node:fs/promises';

const BASE = '${base}';
const KEY = process.env.BWB_API_KEY!;
const auth = { Authorization: \`Bearer \${KEY}\` };

// 1. mint upload -> { uploadId, signedUrl }
const up = await fetch(\`\${BASE}/api/v1/uploads\`, {
  method: 'POST',
  headers: { ...auth, 'Content-Type': 'application/json' },
  body: JSON.stringify({ filename: 'input.wav', bytes: 12345678 }),
}).then((r) => r.json());

// 2. PUT the file to the signed URL
await fetch(up.signedUrl, { method: 'PUT', headers: up.headers, body: await readFile('input.wav') });

// 3. create the master
const job = await fetch(\`\${BASE}/api/v1/masters\`, {
  method: 'POST',
  headers: { ...auth, 'Content-Type': 'application/json', 'Idempotency-Key': crypto.randomUUID() },
  body: JSON.stringify({ uploadId: up.uploadId, preset: '${presetId}', mode: '${mode}', targetLufs: ${T} }),
}).then((r) => r.json());`,
    python: `import os, uuid, requests

BASE = "${base}"
AUTH = {"Authorization": f"Bearer {os.environ['BWB_API_KEY']}"}

up = requests.post(f"{BASE}/api/v1/uploads", headers=AUTH,
                   json={"filename": "input.wav", "bytes": 12345678}).json()
with open("input.wav", "rb") as f:
    requests.put(up["signedUrl"], data=f, headers=up["headers"]).raise_for_status()
job = requests.post(
    f"{BASE}/api/v1/masters",
    headers={**AUTH, "Idempotency-Key": str(uuid.uuid4())},
    json={"uploadId": up["uploadId"], "preset": "${presetId}", "mode": "${mode}", "targetLufs": ${T}},
).json()`,
  };
}

export const ERROR_TABLE: { code: string; status: number; meaning: string; fix: string }[] = [
  { code: 'unauthorized', status: 401, meaning: 'Missing or invalid key', fix: 'Send Authorization: Bearer bwb_live_...' },
  { code: 'forbidden', status: 403, meaning: 'Request carried a browser Origin header', fix: 'Call the API from your server only' },
  { code: 'validation_failed', status: 422, meaning: 'A parameter is out of range', fix: 'See the hint in the error body' },
  { code: 'unknown_preset', status: 422, meaning: 'Preset ID not recognised', fix: 'Use an ID from GET /api/v1/presets' },
  { code: 'unsupported_audio', status: 422, meaning: 'File is not a readable WAV', fix: 'Export 16/24/32-bit PCM or float WAV' },
  { code: 'probe_blocked', status: 422, meaning: 'Pure synthetic test tone', fix: 'Upload program material. Never billed.' },
  { code: 'idempotency_mismatch', status: 422, meaning: 'Idempotency-Key reused with other params', fix: 'Use a new key' },
  { code: 'idempotency_in_progress', status: 409, meaning: 'Same key still processing', fix: 'Poll the existing master' },
  { code: 'expired', status: 410, meaning: 'Master older than 5 minutes', fix: 'Download sooner, or submit again' },
  { code: 'payload_too_large', status: 413, meaning: 'Multipart file over 4 MB', fix: 'Use uploads + { uploadId }' },
  { code: 'insufficient_balance', status: 402, meaning: 'Not enough minutes', fix: 'Top up or shorten the file' },
  { code: 'spend_cap_exceeded', status: 402, meaning: 'Monthly spend cap reached', fix: 'Raise the cap in the dashboard' },
  { code: 'rate_limited', status: 429, meaning: 'Over 12 masters, 60 uploads or 240 status calls per minute', fix: 'Wait for Retry-After' },
  { code: 'storage_not_configured', status: 503, meaning: 'Large-file storage not set up', fix: 'Configure Supabase Storage' },
];
