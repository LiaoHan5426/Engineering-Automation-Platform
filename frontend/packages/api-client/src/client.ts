import createClient, { type Client, type ClientOptions } from "openapi-fetch";
import type { paths } from "./openapi-paths.ts";

export type ControlPlaneApiClient = Client<paths>;

export interface ApiClientOptions {
  readonly baseUrl?: string;
  readonly fetch?: typeof fetch;
}

export function createControlPlaneApiClient(options: ApiClientOptions = {}): ControlPlaneApiClient {
  const clientOptions: ClientOptions = {
    baseUrl: options.baseUrl ?? "",
    ...(options.fetch ? { fetch: options.fetch } : {}),
  };
  return createClient<paths>(clientOptions);
}

let sharedClient: ControlPlaneApiClient | null = null;

/**
 * Configures the singleton API client shared between the portal shell and MF modules.
 */
export function configureApiClient(options: ApiClientOptions = {}): ControlPlaneApiClient {
  sharedClient = createControlPlaneApiClient(options);
  return sharedClient;
}

/**
 * Returns the configured singleton API client, lazily creating a default one if needed.
 */
export function getApiClient(): ControlPlaneApiClient {
  if (!sharedClient) {
    sharedClient = createControlPlaneApiClient();
  }
  return sharedClient;
}
