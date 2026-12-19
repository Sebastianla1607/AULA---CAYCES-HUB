process.env.ADMIN_ENABLED = "true";
process.env.VITE_ENABLE_ADMIN = "true";
process.env.PORT ||= "3001";

await import("../server.ts");
