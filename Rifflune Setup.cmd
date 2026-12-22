@echo off
setlocal
pushd "%~dp0discord" || exit /b 1
set "CSC=%SystemRoot%\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
if not exist "%CSC%" (
  echo Windows x64 with .NET Framework 4.x is required.
  goto failed
)
"%CSC%" /nologo /target:exe /platform:x64 /codepage:65001 /r:System.Web.Extensions.dll /out:RiffluneSetup.exe Setup.cs
if errorlevel 1 goto failed
if /i "%~1"=="--check" goto check
RiffluneSetup.exe
if errorlevel 1 goto failed
popd
pause
exit /b 0
:check
RiffluneSetup.exe --check
if errorlevel 1 goto failed
popd
exit /b 0
:failed
echo Setup failed. Open Rifflune Help - Windows module
popd
if /i not "%~1"=="--check" pause
exit /b 1
