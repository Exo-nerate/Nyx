// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../lib/stellar/config", () => ({
  stellarConfig: { networkPassphrase: "test-passphrase", name: "testnet", rpcUrl: "https://rpc.example.test" },
}));

vi.mock("next/navigation", () => ({
  usePathname: () => currentPathname,
}));

vi.mock("../components/WalletProvider", () => ({
  useWallet: () => ({ walletStatus: currentWalletStatus }),
}));

let currentPathname = "/";
let currentWalletStatus = "locked";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { RpcHealthBadge } from "../components/RpcHealthBadge";

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  currentPathname = "/";
  currentWalletStatus = "locked";
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  vi.stubGlobal("fetch", vi.fn(async () => ({
    ok: true,
    json: async () => ({ result: { status: "healthy", sequence: 1, closeTime: new Date().toISOString() } }),
  })));
});

afterEach(async () => {
  await act(async () => { root.unmount(); });
  container.remove();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

async function renderBadge() {
  await act(async () => { root.render(<RpcHealthBadge />); });
  await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
}

describe("RpcHealthBadge auto-poll gating", () => {
  it("does not call the RPC on a locked dashboard", async () => {
    currentWalletStatus = "locked";
    currentPathname = "/";
    await renderBadge();
    expect(vi.mocked(fetch)).not.toHaveBeenCalled();
  });

  it("does not call the RPC on an unlocked non-Soroban route", async () => {
    currentWalletStatus = "unlocked";
    currentPathname = "/send";
    await renderBadge();
    expect(vi.mocked(fetch)).not.toHaveBeenCalled();
  });

  it("calls the RPC on an unlocked Soroban route", async () => {
    currentWalletStatus = "unlocked";
    currentPathname = "/contracts";
    await renderBadge();
    expect(vi.mocked(fetch)).toHaveBeenCalled();
  });
});