// The automatic `initialize`: sent once per connection, before the first
// session request, shared by concurrent calls and by an explicit initialize().

import { describe, it, expect } from "vitest";
import type { AnyMessage, Stream } from "@agentclientprotocol/sdk";
import { AcpQuery } from "../src/index.js";
import { mockAcpAgent, type MockAcpAgentOptions } from "../src/testing/mockAgent.js";

type Sent = { method?: string; params?: Record<string, unknown> };

/** Connect over an in-memory stream and record what the client puts on the wire. */
function connectTapped(q: AcpQuery, opts: MockAcpAgentOptions = {}, name?: string): Sent[] {
  const sent: Sent[] = [];
  const toAgent = new TransformStream<AnyMessage, AnyMessage>({
    transform(message, controller) {
      sent.push(message as Sent);
      controller.enqueue(message);
    },
  });
  const toClient = new TransformStream<AnyMessage, AnyMessage>();
  mockAcpAgent(opts).connect({ writable: toClient.writable, readable: toAgent.readable });
  q.connect({ writable: toAgent.writable, readable: toClient.readable }, name ? { name } : {});
  return sent;
}

/** A transport whose far end never answers. */
const silentStream = (): Stream => ({
  writable: new WritableStream<AnyMessage>(),
  readable: new ReadableStream<AnyMessage>(),
});

const methods = (sent: Sent[]) => sent.map((m) => m.method);

describe("automatic initialize", () => {
  const firstCalls: Array<[string, (q: AcpQuery) => Promise<unknown>]> = [
    ["session/new", (q) => q.newSession()],
    ["session/list", (q) => q.listSessions()],
    ["session/load", (q) => q.loadSession("s1")],
    ["session/prompt", (q) => q.prompt("s1", "hi")],
  ];
  it.each(firstCalls)("goes out before a first %s, and only once", async (method, call) => {
    const q = new AcpQuery();
    const sent = connectTapped(q, { listSessions: () => ({ sessions: [] }), onLoad: () => {} });
    await call(q);
    expect(methods(sent)).toEqual(["initialize", method]);
    await q.newSession();
    expect(methods(sent)).toEqual(["initialize", method, "session/new"]);
    await q.close();
  });

  it("concurrent first calls share one initialize", async () => {
    const q = new AcpQuery();
    const sent = connectTapped(q);
    const [a, b, res] = await Promise.all([q.newSession("/a"), q.newSession("/b"), q.initialize()]);
    expect(a).not.toBe(b);
    expect(res.protocolVersion).toBe(1);
    expect(methods(sent)).toEqual(["initialize", "session/new", "session/new"]);
    await q.close();
  });

  it("an explicit initialize() returns the response and is not sent twice", async () => {
    const q = new AcpQuery();
    const sent = connectTapped(q);
    const res = await q.initialize();
    expect(res.protocolVersion).toBe(1);
    await q.newSession();
    expect(await q.initialize()).toBe(res);
    expect(methods(sent)).toEqual(["initialize", "session/new"]);
    await q.close();
  });

  it("advertises exactly clientCapabilities(): nothing unless configured", async () => {
    const bare = new AcpQuery();
    const bareSent = connectTapped(bare);
    await bare.newSession();
    expect(bareSent[0]!.params!.clientCapabilities).toEqual({});
    await bare.close();

    const reader = new AcpQuery({ fs: { readTextFile: () => ({ content: "" }) } });
    const readerSent = connectTapped(reader);
    await reader.newSession();
    expect(readerSent[0]!.params!.clientCapabilities).toEqual({
      fs: { readTextFile: true, writeTextFile: false },
    });
    await reader.close();
  });

  it("a reconnect sends it again", async () => {
    const q = new AcpQuery();
    await (connectTapped(q), q.newSession());
    await q.close();
    const sent = connectTapped(q);
    await q.newSession();
    expect(methods(sent)).toEqual(["initialize", "session/new"]);
    await q.close();
  });

  it("a failure rejects the waiting calls, leaves the peer connecting, and is retried", async () => {
    let attempts = 0;
    const q = new AcpQuery();
    const sent = connectTapped(
      q,
      {
        onInitialize: () => {
          if (++attempts === 1) throw new Error("not yet");
        },
      },
      "flaky",
    );
    const results = await Promise.allSettled([q.newSession(), q.newSession()]);
    expect(results.map((r) => r.status)).toEqual(["rejected", "rejected"]);
    expect(methods(sent)).toEqual(["initialize"]); // no session/new was sent
    expect(q.status.get("flaky")?.state).toBe("connecting");

    await q.newSession();
    expect(attempts).toBe(2);
    expect(q.status.get("flaky")?.state).toBe("ready");
    await q.close();
  });

  it("marks the peer ready once, when initialize succeeds", async () => {
    const q = new AcpQuery();
    const states: string[] = [];
    q.status.subscribe(() => states.push(q.status.get("a")!.state));
    connectTapped(q, {}, "a");
    await q.initialize();
    expect(states).toEqual(["connecting", "ready"]);
    await q.prompt(await q.newSession(), "hi");
    expect(states).toEqual(["connecting", "ready"]);
    await q.close();
  });

  it("a call left waiting on a replaced connection rejects and does not reach the new one", async () => {
    const q = new AcpQuery();
    q.connect(silentStream(), { name: "old" });
    const waiting = q.newSession("/old").then(
      () => "resolved",
      () => "rejected",
    );
    await q.close();
    const sent = connectTapped(q, {}, "new");
    expect(await waiting).toBe("rejected");
    expect(sent).toEqual([]);
    expect(q.status.get("new")?.state).toBe("connecting");
    await q.newSession();
    expect(methods(sent)).toEqual(["initialize", "session/new"]);
    await q.close();
  });

  it("cancel() right after a first prompt() still follows it on the wire", async () => {
    const q = new AcpQuery();
    const sent = connectTapped(q, {
      onPrompt: async ({ whenCancelled }) => {
        await whenCancelled;
      },
    });
    const turn = q.prompt("s1", "long job");
    await q.cancel("s1");
    expect(await turn).toBe("cancelled");
    expect(methods(sent)).toEqual(["initialize", "session/prompt", "session/cancel"]);
    await q.close();
  });

  it("calls made before connect() reject, and work once connected", async () => {
    const q = new AcpQuery();
    await expect(q.listSessions()).rejects.toThrow("connect() first");
    connectTapped(q, { listSessions: () => ({ sessions: [{ sessionId: "s1", cwd: "/" }] }) });
    expect(await q.listSessions()).toHaveLength(1);
    await q.close();
  });
});
