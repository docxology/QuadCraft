@echo off
setlocal DisableDelayedExpansion
if "%~1"=="" (echo Usage: JsEval.bat codexLiveNumber "JavaScript code" 1>&2& exit /b 2)
if "%~2"=="" (echo Usage: JsEval.bat codexLiveNumber "JavaScript code" 1>&2& exit /b 2)
if not "%~3"=="" (echo Usage: JsEval.bat codexLiveNumber "JavaScript code" 1>&2& exit /b 2)
curl.exe --fail-with-body --silent --show-error "http://localhost:8080/QuadCraft/JsEvalCodexServer/JsEvalCodexServer.jsp?evalOne=%~1" -H "Origin: http://localhost:8080" -H "Sec-Fetch-Site: same-origin" -H "X-Varjs-q.Opt.EnableJsEvalCodexServer: 1" -H "X-Varjs-q.Opt.EnableBellsackMultiplayerServer: 0" -H "Content-Type: text/plain; charset=UTF-8" --data-binary "%~2"
exit /b %errorlevel%
