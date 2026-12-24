export interface PortalModuleRecord {
  id: string;
  name: string;
  version: string;
  entry: string;
  status: "active" | "canary";
}

export interface PortalModuleUpdatePayload {
  version?: string;
  entry?: string;
  status?: "active" | "canary";
}

/**
 * OpenAPI `paths` contract for `/api/eap/*` control-plane endpoints
 * (aligned with Python FastAPI MVP and Spring Boot 4 + JDK 25 control plane).
 */
export interface paths {
  "/api/eap/portal/modules": {
    get: {
      responses: {
        200: {
          content: {
            "application/json": {
              modules: PortalModuleRecord[];
            };
          };
        };
      };
    };
  };
  "/api/eap/portal/modules/{id}": {
    put: {
      parameters: {
        path: {
          id: string;
        };
      };
      requestBody: {
        content: {
          "application/json": PortalModuleUpdatePayload;
        };
      };
      responses: {
        200: {
          content: {
            "application/json": {
              module: PortalModuleRecord;
            };
          };
        };
        404: {
          content: {
            "application/json": {
              error: string;
            };
          };
        };
      };
    };
  };
}
