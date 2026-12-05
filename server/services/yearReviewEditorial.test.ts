import assert from "node:assert/strict";
import test from "node:test";
import { createReviewEditor } from "./yearReviewEditorial";

test("recap editorial call uses Luna structured output and a shared, data-free cache", async () => {
  let calls = 0;
  const select = createReviewEditor({ getKey: () => "fixture", request: async (url, options) => {
    calls++;
    assert.equal(url, "https://api.openai.com/v1/responses");
    const body = JSON.parse(String(options?.body));
    assert.equal(body.model, "gpt-6-luna");
    assert.equal(body.store, false);
    assert.deepEqual(body.text.format.schema.properties.tone.enum, ["quiet", "forward", "reflective"]);
    assert.equal(body.input, "Choose the strongest tone for the final frame of the running recap.");
    assert.ok(options?.signal);
    return Response.json({ status: "completed", output: [{ content: [{ type: "output_text", text: '{"tone":"forward"}' }] }] });
  }});
  assert.deepEqual(await Promise.all([select(), select(), select()]), ["forward", "forward", "forward"]);
  assert.equal(await select(), "forward");
  assert.equal(calls, 1);
});
test("rejects unrecognized model content and recovers after outage", async () => {
  const responses = [
    new Response("", { status: 429 }),
    Response.json({ status: "completed", output: [{ content: [{ type: "output_text", text: '{"tone":"invented"}' }] }] }),
    Response.json({ status: "completed", output: [{ content: [{ type: "output_text", text: '{"tone":"quiet"}' }] }] }),
  ];
  let time = 0;
  const select = createReviewEditor({ getKey: () => "fixture", now: () => time, request: async () => responses.shift()! });
  assert.equal(await select(), "reflective");
  assert.equal(await select(), "reflective");
  time += 16 * 60_000;
  assert.equal(await select(), "reflective");
  time += 16 * 60_000;
  assert.equal(await select(), "quiet");
  assert.equal(await createReviewEditor({ getKey: () => undefined })(), "reflective");
});
