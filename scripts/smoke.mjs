// Execute the production adapters with real requests, using the OS TLS store.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { writeFile } from "node:fs/promises";
import { createServer } from "vite";
const exec = promisify(execFile);
let proxy;
if (process.platform === "darwin") {
  const { stdout } = await exec("scutil", ["--proxy"]);
  const host = stdout.match(/HTTPSProxy\s*:\s*(\S+)/)?.[1];
  const port = stdout.match(/HTTPSPort\s*:\s*(\d+)/)?.[1];
  if (/HTTPSEnable\s*:\s*1/.test(stdout) && host && port)
    proxy = `http://${host}:${port}`;
}
const originalFetch = globalThis.fetch;
const requests = [];
globalThis.fetch = async (input, options = {}) => {
  const args = [
    "--silent",
    "--show-error",
    "--max-time",
    "10",
    "--write-out",
    "\n%{http_code}\n%{content_type}",
  ];
  if (proxy) args.push("--proxy", proxy);
  args.push("--url", String(input));
  const { stdout } = await exec("curl", args, {
    signal: options.signal ?? undefined,
    maxBuffer: 2 * 1024 * 1024,
    encoding: "buffer",
  });
  const contentStart = stdout.lastIndexOf(10);
  const statusStart = stdout.lastIndexOf(10, contentStart - 1);
  const contentType = stdout.subarray(contentStart + 1).toString("utf8");
  const status = Number(
    stdout.subarray(statusStart + 1, contentStart).toString("ascii"),
  );
  requests.push({ origin: new URL(input).origin, status });
  return new Response(stdout.subarray(0, statusStart), {
    status,
    headers: { "Content-Type": contentType || "application/json" },
  });
};
const server = await createServer({
  server: { middlewareMode: true },
  appType: "custom",
});
const results = [];
async function check(test, run) {
  try {
    results.push({ test, passed: true, ...(await run()) });
  } catch (error) {
    results.push({ test, passed: false, error: error.code ?? error.message });
  }
}
try {
  const { translate } = await server.ssrLoadModule(
    "/src/providers/translation.ts",
  );
  const { translateMemory } = await server.ssrLoadModule(
    "/src/providers/mymemory.ts",
  );
  const { lookupBilingual } = await server.ssrLoadModule(
    "/src/providers/youdao.ts",
  );
  const { lookup } = await server.ssrLoadModule(
    "/src/providers/free-dictionary.ts",
  );
  const { googleAudio } = await server.ssrLoadModule(
    "/src/providers/google-tts.ts",
  );
  const signal = () => new AbortController().signal;
  for (const [lang, text] of [
    ["en-US", "The incident happened during a safety experiment."],
    ["zh-CN", "这是一次安全实验。"],
  ]) {
    await check("Google Translate audio " + lang, async () => {
      const blob = await googleAudio(text, lang, signal());
      if (blob.size < 1000) throw new Error("Audio too small");
      return {
        provider: "google-translate-web-tts",
        contentType: blob.type,
        bytes: blob.size,
      };
    });
  }
  await check("sentence with free fallback", async () => {
    const result = await translate(
      "In addition, maps help us find our way.",
      signal(),
    );
    if (!/[\u3400-\u9fff]/.test(result.translatedText))
      throw new Error("Chinese translation missing");
    return result;
  });
  await check("independent MyMemory free source", async () => {
    const result = await translateMemory("Maps show us the way.", signal());
    if (!/[\u3400-\u9fff]/.test(result.translatedText))
      throw new Error("Chinese translation missing");
    return result;
  });
  for (const word of ["addition", "maps", "encapsulates", "plumbing"]) {
    await check(word, async () => {
      const result = await lookupBilingual(word, signal());
      if (!result.compactSenses?.length || !result.phonetics.length)
        throw new Error("Chinese senses or IPA missing");
      if (
        word === "maps" &&
        (result.headword !== "map" ||
          !result.compactSenses.some((s) => s.partOfSpeech === "v."))
      )
        throw new Error("maps inflection mismatch");
      return {
        headword: result.headword,
        matchedAs: result.matchedAs,
        ipa: result.phonetics,
        compactSenses: result.compactSenses,
      };
    });
  }
  await check("optional English details", async () => {
    const result = await lookup("addition", signal());
    return {
      headword: result.headword,
      definitions: result.meanings.reduce(
        (n, m) => n + m.definitions.length,
        0,
      ),
    };
  });
} finally {
  globalThis.fetch = originalFetch;
  await server.close();
  await writeFile(
    "docs/provider-smoke.json",
    JSON.stringify(
      {
        version: "0.3.0",
        testedAt: new Date().toISOString(),
        network: proxy ? "existing macOS system proxy" : "default network",
        requests,
        results,
      },
      null,
      2,
    ) + "\n",
  );
  for (const result of results) console.log(JSON.stringify(result));
}
if (results.some((r) => !r.passed)) process.exitCode = 1;
