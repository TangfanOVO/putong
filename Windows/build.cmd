@echo off
setlocal
cd /d "%~dp0"
set "TEMP=%CD%"
set "TMP=%CD%"
set "FW=%WINDIR%\Microsoft.NET\Framework64\v4.0.30319"
set "WPF=%FW%\WPF"
"%FW%\csc.exe" /nologo /target:winexe /platform:x64 /codepage:65001 /optimize+ /win32icon:Putong.ico /win32manifest:Putong.manifest /out:Putong.exe ^
 /r:"%FW%\System.Windows.Forms.dll" /r:"%FW%\System.Drawing.dll" /r:"%FW%\System.Web.Extensions.dll" /r:"%FW%\System.Xaml.dll" ^
 /r:"%WPF%\WindowsBase.dll" /r:"%WPF%\PresentationFramework.dll" /r:"%WPF%\PresentationCore.dll" ^
 /r:Microsoft.Web.WebView2.Core.dll /r:Microsoft.Web.WebView2.Wpf.dll ^
 /resource:scene.html,Putong.scene.html /resource:LICENSE,Putong.LICENSE /resource:CREDITS.md,Putong.CREDITS.md ^
 /resource:WebView2-LICENSE.txt,Putong.WebView2-LICENSE.txt /resource:WebView2-NOTICE.txt,Putong.WebView2-NOTICE.txt ^
 /resource:WebView2Loader.dll,Putong.WebView2Loader.dll ^
 /resource:Microsoft.Web.WebView2.Core.dll,Putong.Microsoft.Web.WebView2.Core.dll ^
 /resource:Microsoft.Web.WebView2.Wpf.dll,Putong.Microsoft.Web.WebView2.Wpf.dll ^
 Bundle.cs Putong.cs Mouse.cs Check.cs Menu.cs PreviewLink.cs Updates.cs
exit /b %errorlevel%
