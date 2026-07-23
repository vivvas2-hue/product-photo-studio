' Double-click to start the server silently (no console window) and open the browser.
' Equivalent of the macOS 제품사진스튜디오.app launcher.
Dim shell, baseDir
Set shell = CreateObject("WScript.Shell")
baseDir = Left(WScript.ScriptFullName, InStrRev(WScript.ScriptFullName, "\"))
shell.Run "powershell -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File """ & baseDir & "scripts\start.ps1""", 0, False
