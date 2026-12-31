type DeckyBackendCallImplementation = <Return>(route: string, ...args: unknown[]) => Promise<Return>;

let deckyBackendCallImplementation: DeckyBackendCallImplementation | undefined;
let deckyBackendCallPromise: Promise<DeckyBackendCallImplementation> | undefined;
const communityRequests = new Map<string, Promise<unknown>>();
const sharedCommunityRoutes = new Set(["players","comparison","leaderboard","weekly","sprint","profile"]);

export function setDeckyBackendCallImplementationForTests(
  implementation: DeckyBackendCallImplementation | undefined,
): void {
  deckyBackendCallImplementation = implementation;
  deckyBackendCallPromise = undefined;
  communityRequests.clear();
}

async function resolveDeckyBackendCallImplementation(): Promise<DeckyBackendCallImplementation> {
  if (deckyBackendCallImplementation !== undefined) {
    return deckyBackendCallImplementation;
  }

  if (deckyBackendCallPromise === undefined) {
    deckyBackendCallPromise = import("@decky/api").then(({ call }) => call as DeckyBackendCallImplementation);
  }

  return deckyBackendCallPromise;
}

export async function callDeckyBackendMethod<Return>(
  route: string,
  ...args: unknown[]
): Promise<Return> {
  const call = () => resolveDeckyBackendCallImplementation().then(implementation => implementation<Return>(route,...args));
  if (route !== "ac_cloud_request" || typeof args[0] !== "string" || !sharedCommunityRoutes.has(args[0])) {
    return call();
  }
  // Exact duplicates share a response while pending, even when a dialog
  // closes and immediately reopens. Account and unlock sync stay independent.
  const key = JSON.stringify(args);
  const pending = communityRequests.get(key);
  if (pending) return pending as Promise<Return>;
  const request = call();
  communityRequests.set(key,request);
  try { return await request; }
  finally { if (communityRequests.get(key) === request) communityRequests.delete(key); }
}
