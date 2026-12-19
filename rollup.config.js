import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import deckyPlugin from "@decky/rollup";

const brandAssets = resolve(fileURLToPath(new URL("./src/platform/decky/assets/brand/", import.meta.url)));
const qamFonts = resolve(fileURLToPath(new URL("./src/platform/decky/assets/qam-fonts/", import.meta.url)));
const xboxMedallion = fileURLToPath(new URL("./src/platform/decky/assets/achievement-badge/xbox-360-medallion.svg", import.meta.url));
const xboxProfileSphere = fileURLToPath(new URL("./src/platform/decky/assets/achievement-badge/xbox-360-profile-sphere.png", import.meta.url));
const steamToastSounds = resolve(fileURLToPath(new URL("./src/platform/decky/assets/steam-toast/", import.meta.url)));
const inlineAssetSuffix = "?ac-inline-asset";

export default deckyPlugin({
  plugins: [{
    name: "viewport-diagnostics-test-build",
    transform(_code, id) {
      if (process.env.AC_BUILD_VIEWPORT_DIAGNOSTICS !== "1" ||
        !id.replaceAll("\\", "/").endsWith("/decky-viewport-diagnostics-build.ts")) return null;
      return "export const DECKY_VIEWPORT_DIAGNOSTICS = true;";
    },
  }, {
    name: "psn-native-diagnostics-test-build",
    transform(_code, id) {
      if (process.env.AC_BUILD_PSN_NATIVE_DIAGNOSTICS !== "1" ||
        !id.replaceAll("\\", "/").endsWith("/decky-psn-native-diagnostics-build.ts")) return null;
      return "export const DECKY_PSN_NATIVE_DIAGNOSTICS = true;";
    },
  }, {
    name: "inline-achievement-companion-assets",
    resolveId(source, importer) {
      if (importer === undefined || !source.startsWith("./")) return null;
      const assetPath = resolve(dirname(importer), source);
      if (assetPath === xboxMedallion || assetPath === xboxProfileSphere || source.endsWith(".svg") && dirname(assetPath) === brandAssets ||
          source.endsWith(".woff2") && dirname(assetPath) === qamFonts ||
          source.endsWith(".ogg") && dirname(assetPath) === steamToastSounds) return assetPath + inlineAssetSuffix;
      return null;
    },
    load(id) {
      if (!id.endsWith(inlineAssetSuffix)) return null;

      // These resources also load in Steam windows with a different origin.
      const assetPath = id.slice(0, -inlineAssetSuffix.length);
      this.addWatchFile(assetPath);
      const url = assetPath === xboxProfileSphere
        ? "data:image/png;base64," + readFileSync(assetPath, "base64")
        : assetPath.endsWith(".woff2")
        ? `data:font/woff2;base64,${readFileSync(assetPath, "base64")}`
        : assetPath.endsWith(".ogg") ? `data:audio/ogg;base64,${readFileSync(assetPath, "base64")}`
          : `data:image/svg+xml,${encodeURIComponent(readFileSync(assetPath, "utf8"))}`;
      return `export default ${JSON.stringify(url)};`;
    },
  }],
});
