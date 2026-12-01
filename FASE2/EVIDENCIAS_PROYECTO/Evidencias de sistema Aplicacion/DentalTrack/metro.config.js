const { getDefaultConfig } = require("expo/metro-config");
const { createHash } = require("node:crypto");
const { withUniwindConfig } = require("uniwind/metro");

const config = getDefaultConfig(__dirname);

// Environment inlining must never reuse a demo transform in an authenticated build.
config.cacheVersion = createHash("sha256")
  .update(
    JSON.stringify([
      process.env.EXPO_PUBLIC_DESIGN_PREVIEW,
      process.env.EXPO_PUBLIC_UI_REVIEW,
      process.env.EXPO_PUBLIC_SUPABASE_URL,
      process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
      process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
    ]),
  )
  .digest("hex");

module.exports = withUniwindConfig(config, {
  cssEntryFile: "./global.css",
  dtsFile: "./src/ui/uniwind-types.d.ts",
});
