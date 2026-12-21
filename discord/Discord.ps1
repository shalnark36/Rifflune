param([string]$ExtensionId)
$ErrorActionPreference='Stop'
$root=Join-Path $env:LOCALAPPDATA 'Rifflune'
# Keep existing native registrations during an in-place upgrade.
$legacy=Join-Path $env:LOCALAPPDATA 'VK Pulse'
if(Test-Path -LiteralPath (Join-Path $legacy 'discord.json')){$root=$legacy}
$key='HKCU:\Software\Google\Chrome\NativeMessagingHosts\ru.vkpulse.discord'
if($ExtensionId -eq 'remove'){
    & (Join-Path $PSScriptRoot 'Signal.ps1') 'remove'
    if((Test-Path $key) -and ((Get-Item $key).GetValue('') -eq (Join-Path $root 'discord.json'))){
        Remove-Item -LiteralPath $key
        foreach($file in 'discord.json','DiscordBridge.exe','WebView2Loader.dll','Microsoft.Web.WebView2.Core.dll','Microsoft.Web.WebView2.Wpf.dll','LICENSE.txt','NOTICE.txt','icon.txt'){
            $path=Join-Path $root $file
            if(Test-Path $path){Remove-Item -LiteralPath $path}
        }
    }
    return
}
if(!$ExtensionId){
    $path=Split-Path -Parent $PSScriptRoot
    $digest=[Security.Cryptography.SHA256]::Create().ComputeHash([Text.Encoding]::Unicode.GetBytes($path))
    $ExtensionId=-join ($digest[0..15] | ForEach-Object {[char](97+($_ -shr 4));[char](97+($_ -band 15))})
}
if($ExtensionId -cnotmatch '^[a-p]{32}$'){throw 'Invalid Chrome extension ID'}
New-Item -Path $root -ItemType Directory -Force | Out-Null
$exe=Join-Path $root 'DiscordBridge.exe'
& (Join-Path $PSScriptRoot 'Build.ps1') -Destination $root
$manifest=Join-Path $root 'discord.json'
$json=@{name='ru.vkpulse.discord';description='Rifflune Discord Rich Presence';path=$exe;type='stdio';allowed_origins=@("chrome-extension://$ExtensionId/")}|ConvertTo-Json
[IO.File]::WriteAllText($manifest,$json,[Text.UTF8Encoding]::new($false))
New-Item -Path $key -Force | Out-Null
Set-Item -Path $key -Value $manifest
Write-Output "Rifflune Discord bridge installed for $ExtensionId"

& (Join-Path $PSScriptRoot 'Signal.ps1') $ExtensionId
