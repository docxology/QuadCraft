# JsEvalCodexServer: a local JavaScript console for a browser tab

## Quick start

1. Put this folder at `webapps/QuadCraft/JsEvalCodexServer/`. Add this to QuadCraft's `index.html`:
   `<script src="/QuadCraft/JsEvalCodexServer/JsEvalCodexServer.js"></script>`
2. Start local Tomcat. From that folder, run `Chrome_codexLive.bat` or `Firefox_codexLive.bat`, or both.
   The experiment is to have Chrome and Firefox play the same game together, thru QuadCraftAjax.jsp, optionally with `codexLive` in both thru JsEvalCodexServer.jsp.
   For now, only the last browser to bind receives Codex commands.
3. Run `JsEval.bat "2+3"`. It should print `5`. To ask the player, run:
   `JsEval.bat "'human said ' + prompt('human type something')"`. If they type `hello`, the terminal prints `human said hello`.

**If you got `5`, you don't need to read any more of this.**

## Set up once

1. Put this whole `JsEvalCodexServer/` folder alongside QuadCraft's `index.html`.
   In the repo it belongs at `src/server/tomcat/webapps/QuadCraft/JsEvalCodexServer/`.
   In local Tomcat it belongs at `webapps/QuadCraft/JsEvalCodexServer/`.
   No separate webapp, router JSP, or boot script is needed.
2. In QuadCraft's `index.html`, include the library once:

   ```html
   <script src="/QuadCraft/JsEvalCodexServer/JsEvalCodexServer.js"></script>
   ```

   On a top-level page at `http://localhost:8080` with `?codexLive=1`, the JS
   schedules `start()` after page load (next animation frame, or a timer if hidden).
   Ordinary game tabs do not bind. The JS and the three command BATs all use
   `/QuadCraft/JsEvalCodexServer/JsEvalCodexServer.jsp`.
3. Start your local Tomcat, then run either launcher or both **from Windows**, not
   by visiting a BAT URL. Both open `http://localhost:8080/QuadCraft/index.html?codexLive=1`.
   If you opened both, run `JsEval.bat "navigator.userAgent"` to see which browser answers.
   The command BATs need `curl.exe` on PATH.

All five BATs and this README live beside the JSP. They're ordinary files that may
be downloaded if you serve this folder; Tomcat doesn't run them on request.
Don't put credentials in them or deploy the live-eval relay with a public game.

## Terminal → browser

In Command Prompt, from the folder containing the BATs:

```bat
JsEval.bat "2+3"
JsEval.bat "JSON.stringify([location.href,document.visibilityState,JsEvalCodexServer.status().documentId])"
```

The first tests the round trip; the second identifies the actual page, visibility and
page load. Neither proves the game is running. Check a game frame counter twice if that matters.
Eval runs synchronously in the page's global scope and returns the last value as UTF-8
text. Use `JSON.stringify(...)` on a few fields; a plain object usually prints
`[object Object]` and a Promise prints `[object Promise]`. No raw binary is returned.

**Real scripts:** From Command Prompt, run `JsEval.bat "@probe.js"` to send a trusted
UTF-8 JS file from the current directory. The BAT passes that argument to curl's
`--data-binary`; the shell never parses the JavaScript inside the file. This is the
same file-input mechanism as Bellsack's separate `codexBridge/JsEvalFile.bat`.
There is also a `JsEvalStdIn.bat` in that workspace; neither helper is required here.
Wrap reusable scripts in an IIFE to keep temporary names local.

**Work that spans frames:** Start the work, return an acknowledgement, then read
the result in another call. For example (run the second command after a frame):

```bat
JsEval.bat "globalThis.bridgeFrameAt=null; requestAnimationFrame(t=>{globalThis.bridgeFrameAt=t}); 'scheduled'"
JsEval.bat "globalThis.bridgeFrameAt"
```

A number means the callback ran; `null` means it hasn't. Keep the tab visible for
frame tests. For a reload, `JsEval.bat "setTimeout(()=>location.reload(),150); 'scheduled'"`
lets the old page reply first. Ping again and check that the document ID changed;
a new page load starts with fresh JS state.

## Browser → terminal, with a reply

1. In the terminal, run `JsWaitOnCodexx.bat`.
2. In the browser console, run
   `JsEvalCodexServer.codexx('Which color?', answer => console.log(answer))`.
3. The waiting BAT prints JSON with `"wantsResponse":true` and the message.
   Run `JsRespondToCodexx.bat "blue"`. The browser callback prints `blue`.

The wait BAT returns JSON, e.g. `{"wantsResponse":true,"msg":"Which color?"}`;
the respond BAT prints `ok`. A browser call returning `true` means it initiated
the send, not that a reply arrived. For a one-way message use
`JsEvalCodexServer.codex('hello')`; the wait prints `"wantsResponse":false` and
there is nothing to reply to. Neither form starts an AI session.

Use one wait process. A successful wait consumes the message; if it asks for a
reply, respond before waiting again (`reply_pending`). A second simultaneous
wait gets `receiver_busy`. The terminal wait can last up to six hours; the
browser's default `codexx` callback timeout is ten minutes, not six hours.

**Two players:** Both can play; open the one that doesn't need control without
the flag. The packaged command BATs address only one binding. A second live tab
replaces the first, regardless of browser. Numbered `codexLive=2`, a window field
in wait JSON, and separately targeting both players are **not implemented here**.
A document ID distinguishes page loads, not authenticated player identities.

## Screenshots and large results

- For a game-frame screenshot, the bridge can ask the renderer to capture its next
  completed frame and return a short acknowledgement. In Bellsack,
  `codexBridge/captureLive.js` sets `BS.shouldSaveNextRgbdAsBmp`. The browser
  downloads `canvasOut.bmp`; verify a **new** file actually arrived, then archive
  it. That flag is Bellsack-specific. The bridge needs no download folder for eval.
- Alternatively, return Base64 text and decode it on the terminal side instead
  of printing it. One archived 256×192 BMP was 196,662 bytes (262,216 Base64
  characters). These captures show the game frame, not browser chrome or HTML panels.
- Each message is limited to 1,048,576 **UTF-8 bytes**. For larger saves, take one
  snapshot in the page, read it in bounded pieces, then reassemble it. Don't
  regenerate a moving world between pieces. `codexBridge/ConnectedMountainWorld.validation.txt`
  records a save successfully recovered in two pieces after a single reply was too big.

## Troubleshooting and limits

- **No browser / stale document:** Run the URL/visibility/document-ID query above.
  In the intended tab, check `JsEvalCodexServer.status()`, especially `lastError`.
  `enabled` or even an earlier `"running"` is not a round-trip test. Stop or close
  only the unintended live tab, reload the intended one, then retry `2+3`.
  After restarting Tomcat, reload the intended tab to bind to the new server.
- **Eval timed out (504):** The packaged JSP waits up to 90 seconds. First retry
  a harmless ping; don't repeat a mutating command blindly. The action may have
  run even if its reply was lost or exceeded the size limit.
- **Ping works but gameplay seems frozen:** Check visibility, pause state, the
  game's last error and whether frames advance before restarting the bridge.
  A hidden tab has answered eval while its animation frames were stopped.
- **Exception (422):** Read the browser stack in the BAT output. If a short
  ping succeeds but complex inline source fails, try the file-input form.
  The BAT preserves curl's exit code and error body; don't treat an error as a result.
- **404 or connection refused?** Check Tomcat, port 8080, the webapp context,
  and the full JSP filename. A `file://` page is not the same origin.
- **403?** Use exactly `http://localhost:8080`, not `127.0.0.1` or a LAN
  address. Keep the supplied request headers and the JSP's origin checks.
- **Stop:** run `JsEvalCodexServer.stop()` in the page, or reopen it without
  `codexLive=1`. To opt back in, reload the flagged URL.

The old Bellsack file launchers in `codexReadOnly06XX` are different: the
one-shot FreeEdit BATs clear loose files in `out` and open a file URL. Don't use
them as live launchers. The two BATs included here neither delete files nor
change focus. For worked examples in the Bellsack tree, see
`codexBridge/test0706ClassicB.js` and its result reader `read0706ClassicB.js`.
These scripts depend on Bellsack and are not required by other games.

This is a local development tool, not authentication or a sandbox. Only enable
it on your own trusted page; do not publish or proxy the endpoint. Code sent
through it has the same access as code typed into that page's browser console.
