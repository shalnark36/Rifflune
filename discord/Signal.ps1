param([Parameter(Mandatory=$true)][string]$ExtensionId,[switch]$AdditionalOnly)
$ErrorActionPreference='Stop'
$root=Join-Path $env:LOCALAPPDATA 'Rifflune'
# Keep existing native registrations during an in-place upgrade.
$legacy=Join-Path $env:LOCALAPPDATA 'VK Pulse'
if(Test-Path -LiteralPath (Join-Path $legacy 'discord.json')){$root=$legacy}
$name='ru.vkpulse.youtube'
$path=Join-Path $root 'youtube.json'
$exe=Join-Path $root 'YouTubeSignal.exe'
$firefoxPath=Join-Path $root 'youtube-firefox.json'
$firefoxExe=Join-Path $root 'YouTubeSignalFirefox.exe'
$keys=@{}
foreach($browser in 'Google\Chrome','Microsoft\Edge','Chromium','BraveSoftware\Brave-Browser','Vivaldi','Yandex\YandexBrowser'){
    $keys["HKCU:\Software\$browser\NativeMessagingHosts\$name"]=$path
}
$keys["HKCU:\Software\Mozilla\NativeMessagingHosts\$name"]=$firefoxPath
if($ExtensionId -eq 'remove'){
    foreach($key in $keys.Keys){
        if((Test-Path $key) -and ((Get-Item $key).GetValue('') -eq $keys[$key])){Remove-Item -LiteralPath $key}
    }
    foreach($file in $path,$exe,$firefoxPath,$firefoxExe){if(Test-Path -LiteralPath $file){Remove-Item -LiteralPath $file}}
    return
}
if($ExtensionId -cnotmatch '^[a-p]{32}$'){throw 'Invalid Chrome extension ID'}
New-Item -ItemType Directory -Force -Path $root | Out-Null
if($AdditionalOnly){
    $installed=Get-Content -LiteralPath $path -Raw -Encoding UTF8 | ConvertFrom-Json
    if($installed.name -ne $name -or $installed.path -ne $exe -or
       $installed.allowed_origins -notcontains "chrome-extension://$ExtensionId/" -or
       $installed.allowed_origins -notcontains 'chrome-extension://djgbifoohicenekhdbmepfignemmeokd/' -or
       !(Test-Path -LiteralPath $exe)){throw 'Existing Chrome bridge was not found'}
    $keys.Remove("HKCU:\Software\Google\Chrome\NativeMessagingHosts\$name")
    $keys.Remove("HKCU:\Software\Microsoft\Edge\NativeMessagingHosts\$name")
}
foreach($key in $keys.Keys){
    if(Test-Path -LiteralPath $key){
        $current=(Get-Item -LiteralPath $key).GetValue('')
        if($current -and $current -ne $keys[$key]){throw "Conflicting Rifflune registration at $key"}
    }
}
$target=if($AdditionalOnly){$firefoxExe}else{$exe}
& "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /target:exe /optimize+ "/out:$target" (Join-Path $PSScriptRoot 'Signal.cs')
if($LASTEXITCODE -ne 0){throw 'Signal build failed. Close the browsers and try again.'}
if(!$AdditionalOnly){
    $json=@{name=$name;description='Rifflune YouTube playback signal';path=$exe;type='stdio';allowed_origins=@("chrome-extension://$ExtensionId/",'chrome-extension://djgbifoohicenekhdbmepfignemmeokd/')}|ConvertTo-Json
    [IO.File]::WriteAllText($path,$json,[Text.UTF8Encoding]::new($false))
}
$ff=@{name=$name;description='Rifflune YouTube playback signal';path=$target;type='stdio';allowed_extensions=@('youtube@vk-pulse.local')}|ConvertTo-Json
[IO.File]::WriteAllText($firefoxPath,$ff,[Text.UTF8Encoding]::new($false))
foreach($key in $keys.Keys){
    if(!(Test-Path -LiteralPath $key)){New-Item -Path $key -Force | Out-Null}
    Set-Item -LiteralPath $key -Value $keys[$key]
}
Write-Output 'Rifflune YouTube bridge installed'
