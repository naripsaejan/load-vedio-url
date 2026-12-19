param([string]$Destination = (Join-Path $PSScriptRoot '.tools'))
$ErrorActionPreference = 'Stop'
[IO.Directory]::CreateDirectory($Destination) | Out-Null
Add-Type -AssemblyName System.IO.Compression.FileSystem

$hashes = @{
    'yt-dlp.exe' = '4ECF269CF8D492DF9A1E5C8B52658A2B531BB18CB7739045229707FA3D8C76B6'
    'deno.exe' = '0C4AF03C7512CD49FB3133539A75D4DF13359EA4DC60FBF0029C8303EC061B88'
    'ffmpeg.exe' = 'ED8F66CB877087A96F5BBB40A2944F0E764F2AD8870D5CB647360D912E62BC07'
    'ffprobe.exe' = 'DF0199F606FAA88E9AD192732A7C3987ACFB647663534C297772E17730611A08'
}

function Install-ClipTools([string]$Url, [string[]]$Names) {
    $missing = foreach ($name in $Names) {
        $target = Join-Path $Destination $name
        if (!(Test-Path -LiteralPath $target)) { $name }
        elseif ((Get-FileHash -LiteralPath $target -Algorithm SHA256).Hash -ne $hashes[$name]) {
            throw "Existing $name differs from the pinned version. Move it aside before retrying."
        }
    }
    if (!$missing) { return }

    $temp = [IO.Path]::GetTempFileName()
    $archive = $null
    try {
        Write-Host "Downloading $Url"
        curl.exe -fsSL --retry 2 -o $temp $Url
        if ($LASTEXITCODE -ne 0) { throw "Download failed for $Url" }
        if ($Url.EndsWith('.zip')) {
            $archive = [IO.Compression.ZipFile]::OpenRead($temp)
        }
        foreach ($name in $missing) {
            $file = [IO.Path]::GetTempFileName()
            try {
                if ($archive) {
                    $entry = @($archive.Entries | Where-Object { $_.Name -eq $name })
                    if ($entry.Count -ne 1) { throw "Missing or ambiguous entry for $name" }
                    [IO.Compression.ZipFileExtensions]::ExtractToFile($entry[0], $file, $true)
                } else {
                    Copy-Item -LiteralPath $temp -Destination $file -Force
                }
                if ((Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash -ne $hashes[$name]) {
                    throw "SHA256 mismatch for $name"
                }
                [IO.File]::Copy($file, (Join-Path $Destination $name), $false)
            } finally {
                Remove-Item -LiteralPath $file -Force
            }
        }
    } finally {
        if ($archive) { $archive.Dispose() }
        Remove-Item -LiteralPath $temp -Force
    }
}

Install-ClipTools 'https://github.com/yt-dlp/yt-dlp/releases/download/2026.12.12/yt-dlp.exe' @('yt-dlp.exe')
Install-ClipTools 'https://github.com/denoland/deno/releases/download/v2.9.9/deno-x86_64-pc-windows-msvc.zip' @('deno.exe')
Install-ClipTools 'https://github.com/GyanD/codexffmpeg/releases/download/9.1/ffmpeg-9.1-essentials_build.zip' @('ffmpeg.exe','ffprobe.exe')
Write-Host 'Tools verified. Run npm start'
