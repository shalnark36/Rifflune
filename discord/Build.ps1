param([Parameter(Mandatory=$true)][string]$Destination)
$ErrorActionPreference='Stop'
$root=Split-Path -Parent $PSScriptRoot
$wv=Join-Path $PSScriptRoot 'webview'
New-Item -ItemType Directory -Force -Path $Destination | Out-Null
$exe=Join-Path $Destination 'DiscordBridge.exe'
$icon=Join-Path $Destination 'icon.txt'
[IO.File]::WriteAllText($icon,[Convert]::ToBase64String([IO.File]::ReadAllBytes((Join-Path $root 'icons\icon128.png'))))
$resources=@("/resource:$icon,icon.txt")
foreach($name in 'ui\forest.jpg','ui\popup.html','ui\popup.css','ui\studio.css','ui\player.css','ui\desktop.css','core\common.js','ui\glass.js','ui\effects.js','ui\lang.js','ui\motion.js','ui\inputs.js','ui\sound.js','ui\desktop.js'){
 $resources+="/resource:$(Join-Path $root $name),$(Split-Path -Leaf $name)"
}
foreach($file in 'Microsoft.Web.WebView2.Core.dll','Microsoft.Web.WebView2.Wpf.dll','WebView2Loader.dll','LICENSE.txt','NOTICE.txt'){
 $target=Join-Path $Destination $file
 $src=Join-Path $wv $file
 if(!(Test-Path $target) -or ((Get-FileHash $target).Hash -ne (Get-FileHash $src).Hash)){Copy-Item -LiteralPath $src -Destination $target -Force}
}
& "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /target:exe /platform:x64 /optimize+ /r:System.Web.Extensions.dll /r:System.Drawing.dll "/lib:$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\WPF" /r:System.Xaml.dll /r:WindowsBase.dll /r:PresentationCore.dll /r:PresentationFramework.dll "/r:$wv\Microsoft.Web.WebView2.Core.dll" "/r:$wv\Microsoft.Web.WebView2.Wpf.dll" "/out:$exe" @resources (Join-Path $PSScriptRoot 'DiscordBridge.cs') (Join-Path $PSScriptRoot 'Island.cs')
if($LASTEXITCODE -ne 0){throw 'Build failed'}
