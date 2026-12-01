"use client";

import { magicLinkClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

// The browser's half of sign-in: it only calls our own /api/auth routes.
export const authClient = createAuthClient({ plugins: [magicLinkClient()] });
