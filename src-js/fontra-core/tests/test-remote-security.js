import { expect } from "chai";

import { getRemoteProxy } from "../src/remote.js";

class FakeWebSocket {
  constructor(url) {
    this.url = url;
    this.readyState = 0;
    this.sent = [];
    FakeWebSocket.instances.push(this);
  }

  send(data) {
    this.sent.push(JSON.parse(data));
  }

  open() {
    this.readyState = 1;
    this.onopen?.({});
  }
}

FakeWebSocket.instances = [];

describe("WebSocket authorization token", () => {
  let originalDocument;
  let originalWebSocket;

  beforeEach(() => {
    originalDocument = globalThis.document;
    originalWebSocket = globalThis.WebSocket;
    globalThis.document = { addEventListener() {} };
    globalThis.WebSocket = FakeWebSocket;
    FakeWebSocket.instances = [];
  });

  afterEach(() => {
    globalThis.document = originalDocument;
    globalThis.WebSocket = originalWebSocket;
  });

  async function firstMessage(options) {
    const connecting = getRemoteProxy("ws://localhost:8000/websocket", options);
    const ws = FakeWebSocket.instances[0];
    ws.open();
    await connecting;
    return ws.sent[0];
  }

  it("echoes the session token in the first message", async () => {
    const message = await firstMessage({ authorizationToken: "secret-token" });
    expect(message["authorization-token"]).to.equal("secret-token");
    expect(message["client-uuid"]).to.be.a("string");
  });

  it("keeps non-browser clients token-free", async () => {
    const message = await firstMessage();
    expect(message).to.not.have.property("authorization-token");
  });
});
