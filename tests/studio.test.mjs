import assert from "node:assert/strict";
import test from "node:test";
import {
  MAX_STUDIO_IMAGE_BYTES,
  STUDIO_CAPABILITIES,
  isExpiredLook,
  looksStorageKey,
  orderFitPieces,
  parseFitIds,
  runFitSequence,
  runTryOn,
  validateImageBytes,
} from "../lib/studio.ts";
import {
  createClothsyClient,
  createTryOnToken,
  isSameOrigin,
  verifyTryOnToken,
} from "../lib/clothsy.ts";

test("validates JPEG and PNG magic bytes and size limits", () => {
  assert.equal(validateImageBytes(new Uint8Array()), null);
  assert.equal(
    validateImageBytes(new Uint8Array([0xff, 0xd8, 0xff, 0xe0])),
    "image/jpeg",
  );
  assert.equal(
    validateImageBytes(
      new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    ),
    "image/png",
  );
  // WebP is rejected for Clothsy uploads
  assert.equal(
    validateImageBytes(
      Buffer.from("RIFF1234WEBP", "ascii"),
    ),
    null,
  );
  const oversized = new Uint8Array(MAX_STUDIO_IMAGE_BYTES + 1);
  oversized.set([0xff, 0xd8, 0xff]);
  assert.equal(validateImageBytes(oversized), null);
});

test("exposes verified Clothsy capability boundaries and isolated keys", () => {
  assert.equal(STUDIO_CAPABILITIES.multiGarmentLayering, false);
  assert.equal(STUDIO_CAPABILITIES.providerDeletion, false);
  assert.equal(STUDIO_CAPABILITIES.fitGuarantee, false);
  assert.equal(STUDIO_CAPABILITIES.autoExpiryHours, 24);
  assert.notEqual(looksStorageKey(""), looksStorageKey("user-1"));
  assert.equal(
    isExpiredLook("2020-01-01T00:00:00.000Z", Date.parse("2026-01-01T00:00:00.000Z")),
    true,
  );
  assert.equal(
    isExpiredLook("2027-01-01T00:00:00.000Z", Date.parse("2026-01-01T00:00:00.000Z")),
    false,
  );
});

test("runTryOn progresses stages, handles cancellation and failures", async () => {
  const stages = [];
  let polls = 0;
  const mockProvider = {
    mode: "live",
    capabilities: STUDIO_CAPABILITIES,
    async submit(input) {
      if (!input.adultConsent) throw new Error("Consent required");
      return { id: "tryon_123", token: "tok_abc" };
    },
    async status() {
      polls++;
      if (polls === 1) return { id: "tryon_123", status: "pending", resultUrl: null };
      return {
        id: "tryon_123",
        status: "success",
        resultUrl: "https://api.clothsyai.fabricvton.com/results/demo.jpg",
      };
    },
  };

  const result = await runTryOn(
    mockProvider,
    {
      garmentId: "61",
      person: new Blob([new Uint8Array([0xff, 0xd8, 0xff])], { type: "image/jpeg" }),
      adultConsent: true,
      accessToken: "jwt",
      requestId: "req_12345678",
    },
    new AbortController().signal,
    (stage) => stages.push(stage),
    { intervalMs: 5, timeoutMs: 1000 },
  );
  assert.deepEqual(stages, ["Uploading", "Processing"]);
  assert.equal(
    result.resultUrl,
    "https://api.clothsyai.fabricvton.com/results/demo.jpg",
  );

  const controller = new AbortController();
  await assert.rejects(
    runTryOn(
      mockProvider,
      {
        garmentId: "61",
        person: new Blob([new Uint8Array([0xff, 0xd8, 0xff])], { type: "image/jpeg" }),
        adultConsent: true,
        accessToken: "jwt",
        requestId: "req_12345679",
      },
      controller.signal,
      (stage) => {
        if (stage === "Processing") controller.abort();
      },
      { intervalMs: 50, timeoutMs: 1000 },
    ),
    { name: "AbortError" },
  );
});

test("owner-bound try-on tokens and same-origin checks block cross-account access", async () => {
  const secret = "clothsy_live_test_secret";
  const token = createTryOnToken("tryon_1", "owner-a", secret);
  assert.equal(verifyTryOnToken("tryon_1", "owner-a", token, secret), true);
  assert.equal(verifyTryOnToken("tryon_1", "owner-b", token, secret), false);
  assert.equal(verifyTryOnToken("tryon_2", "owner-a", token, secret), false);

  assert.equal(
    isSameOrigin(
      new Request("https://rewear.example/api/studio", {
        method: "POST",
        headers: {
          host: "rewear.example",
          origin: "https://rewear.example",
          "sec-fetch-site": "same-origin",
        },
      }),
    ),
    true,
  );
  assert.equal(
    isSameOrigin(
      new Request("https://rewear.example/api/studio", {
        method: "POST",
        headers: {
          host: "rewear.example",
          origin: "https://evil.example",
          "sec-fetch-site": "cross-site",
        },
      }),
    ),
    false,
  );

  const client = createClothsyClient(secret, {
    maxRetries: 0,
    fetch: async (url) => {
      const target = String(url);
      if (target.endsWith("/images")) {
        return Response.json(
          { id: "img_1", expiresAt: "2027-01-01T00:00:00.000Z" },
          { status: 201 },
        );
      }
      if (target.endsWith("/tryons")) {
        return Response.json(
          { id: "tryon_1", status: "pending", pollUrl: "/api/v1/tryons/tryon_1" },
          { status: 202 },
        );
      }
      return Response.json({
        id: "tryon_1",
        status: "success",
        resultUrl: "https://api.clothsyai.fabricvton.com/results/1.jpg",
      });
    },
  });

  const uploaded = await client.images.upload(
    new Uint8Array([0xff, 0xd8, 0xff, 0xe0]),
    { contentType: "image/jpeg" },
  );
  assert.equal(uploaded.id, "img_1");
  const created = await client.tryons.create({
    person: { imageId: uploaded.id },
    garment: { imageId: uploaded.id },
    consent: true,
    idempotencyKey: "req_12345678",
  });
  assert.equal(created.id, "tryon_1");
  const done = await client.tryons.retrieve(created.id);
  assert.equal(done.status, "success");
});

test("parseFitIds, orderFitPieces and runFitSequence chain recommended outfit pieces", async () => {
  assert.deepEqual(parseFitIds("?items=56,61,56,41"), ["56", "61", "41"]);
  assert.deepEqual(parseFitIds("?item=61"), ["61"]);
  assert.deepEqual(parseFitIds("?top=58"), ["58"]);
  assert.deepEqual(parseFitIds(""), []);

  const ordered = orderFitPieces([
    { id: "248", name: "Penny Loafers", category: "Shoes" },
    { id: "56", name: "Wool Overcoat", category: "Outerwear" },
    { id: "61", name: "Striped Knit", category: "Tops" },
    { id: "41", name: "Black Joggers", category: "Bottoms" },
  ]);
  assert.deepEqual(
    ordered.map((item) => item.id),
    ["41", "61", "56", "248"],
  );

  const submissions = [];
  const provider = {
    mode: "live",
    capabilities: STUDIO_CAPABILITIES,
    async submit(input) {
      submissions.push({
        garmentId: input.garmentId,
        hasPersonBlob: Boolean(input.person),
        personJobId: input.personJob?.id ?? null,
      });
      return { id: "tryon_" + input.garmentId, token: "tok_" + input.garmentId };
    },
    async status(job) {
      return {
        id: job.id,
        status: "success",
        resultUrl: "https://api.clothsyai.fabricvton.com/results/" + job.id + ".jpg",
      };
    },
  };

  const stages = [];
  const completed = [];
  const result = await runFitSequence(
    provider,
    {
      items: [
        { id: "41", name: "Black Joggers" },
        { id: "61", name: "Striped Knit" },
        { id: "56", name: "Wool Overcoat" },
      ],
      person: new Blob([new Uint8Array([0xff, 0xd8, 0xff])], { type: "image/jpeg" }),
      adultConsent: true,
      accessToken: "jwt",
    },
    new AbortController().signal,
    {
      onStage: (info) => stages.push(`${info.index + 1}/${info.total}:${info.garmentName}:${info.stage}`),
      onStepComplete: (step) => completed.push(step.garmentId),
    },
    { intervalMs: 5, timeoutMs: 1000 },
  );

  assert.equal(result.length, 3);
  assert.deepEqual(completed, ["41", "61", "56"]);
  assert.deepEqual(submissions, [
    { garmentId: "41", hasPersonBlob: true, personJobId: null },
    { garmentId: "61", hasPersonBlob: false, personJobId: "tryon_41" },
    { garmentId: "56", hasPersonBlob: false, personJobId: "tryon_61" },
  ]);
  assert.ok(stages.includes("2/3:Striped Knit:Processing"));
});
