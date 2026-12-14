@echo off
setlocal DisableDelayedExpansion
if "%~1"=="" echo Usage: JsEval.bat "JavaScript code" 1>&2
if "%~1"=="" exit /b 2
curl.exe --fail-with-body --silent --show-error "http://localhost:8080/QuadCraft/JsEvalCodexServer/JsEvalCodexServer.jsp?evalOne" -H "Origin: http://localhost:8080" -H "Sec-Fetch-Site: same-origin" -H "X-Varjs-q.Opt.EnableJsEvalCodexServer: 1" -H "X-Varjs-q.Opt.EnableBellsackMultiplayerServer: 0" -H "Content-Type: text/plain; charset=UTF-8" --data-binary "%~1"
exit /b %errorlevel%
