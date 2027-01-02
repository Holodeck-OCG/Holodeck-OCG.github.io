param(
    [string]$Query = "",
    [switch]$IncludeAltArts,
    [string]$OutDir = "",
    [switch]$NoOpen
)

$ErrorActionPreference = "Stop"
Add-Type -AssemblyName Microsoft.VisualBasic

$RepoRoot = Split-Path -Parent $PSScriptRoot
$DataDir  = Join-Path $RepoRoot "data"
$ImagesDir = Join-Path $RepoRoot "images"

if (-not (Test-Path $DataDir)) {
    Write-Error "Could not find data folder at: $DataDir"
    exit 1
}
if (-not (Test-Path $ImagesDir)) {
    Write-Error "Could not find images folder at: $ImagesDir"
    exit 1
}

function Get-CardImageIndex {
    param([string]$Root)
    $index = @{}
    $exts = @(".webp", ".png", ".jpg", ".jpeg")

    $files = Get-ChildItem -Path $Root -Recurse -File | Where-Object {
        $exts -contains $_.Extension.ToLower() -and $_.DirectoryName -ne $Root
    }

    foreach ($file in $files) {
        $stem = [System.IO.Path]::GetFileNameWithoutExtension($file.Name)
        $exactKey = $stem.Trim().ToUpper()
        # Base ID is everything before the first underscore (e.g. hBP01-051_UR_02 -> hBP01-051)
        $parts = $stem -split "_", 2
        $baseId = $parts[0].Trim().ToUpper()
        $isAlt = ($parts.Count -gt 1)

        $entry = [PSCustomObject]@{
            FileName = $file.Name
            FullPath = $file.FullName
            IsAlt    = $isAlt
        }

        if (-not $index.ContainsKey($baseId)) {
            $index[$baseId] = New-Object System.Collections.ArrayList
        }
        [void]$index[$baseId].Add($entry)

        if ($exactKey -ne $baseId) {
            if (-not $index.ContainsKey($exactKey)) {
                $index[$exactKey] = New-Object System.Collections.ArrayList
            }
            [void]$index[$exactKey].Add($entry)
        }
    }
    return $index
}

function Search-Cards {
    param(
        [string]$SearchTerm,
        [bool]$AltArts,
        [string]$CustomOutDir,
        [bool]$SkipOpen,
        [hashtable]$ImageIndex
    )

    $term = $SearchTerm.Trim()
    if ([string]::IsNullOrWhiteSpace($term)) {
        Write-Host "Empty search term. Skipping." -ForegroundColor Yellow
        return
    }

    $matched = @{}
    $csvFiles = Get-ChildItem -Path $DataDir -Filter "*.csv" | Sort-Object Name

    foreach ($csv in $csvFiles) {
        $parser = New-Object Microsoft.VisualBasic.FileIO.TextFieldParser($csv.FullName, [System.Text.Encoding]::UTF8)
        $parser.TextFieldType = [Microsoft.VisualBasic.FileIO.FieldType]::Delimited
        $parser.SetDelimiters(",")
        $parser.HasFieldsEnclosedInQuotes = $true
        $parser.TrimWhiteSpace = $true

        try {
            if ($parser.EndOfData) { continue }
            $headers = $parser.ReadFields()

            $idIdx = -1; $nameIdx = -1; $tagsIdx = -1; $textIdx = -1
            for ($i = 0; $i -lt $headers.Count; $i++) {
                $h = $headers[$i].Trim().ToLower()
                if ($idIdx -eq -1 -and $h -eq "setcode") { $idIdx = $i }
                elseif ($nameIdx -eq -1 -and $h.Contains("card name")) { $nameIdx = $i }
                elseif ($tagsIdx -eq -1 -and $h.Contains("tag")) { $tagsIdx = $i }
                elseif ($textIdx -eq -1 -and $h -eq "text") { $textIdx = $i }
            }

            if ($idIdx -eq -1 -or $nameIdx -eq -1) { continue }

            while (-not $parser.EndOfData) {
                $cols = $parser.ReadFields()
                if ($null -eq $cols -or $cols.Count -le $nameIdx) { continue }

                $cardId = $cols[$idIdx].Trim()
                if ([string]::IsNullOrWhiteSpace($cardId) -or $cardId.ToLower().Contains("setcode")) { continue }
                if (-not $AltArts -and $cardId.Contains("_")) { continue }

                $name = $cols[$nameIdx]
                $tags = if ($tagsIdx -ge 0 -and $tagsIdx -lt $cols.Count) { $cols[$tagsIdx] } else { "" }
                $text = if ($textIdx -ge 0 -and $textIdx -lt $cols.Count) { $cols[$textIdx] } else { "" }

                $reasons = New-Object System.Collections.ArrayList
                $escapedTerm = [regex]::Escape($term)
                $nameTagPattern = "(?i)\b$escapedTerm"
                # In Effect text, only match inside <...> card-name references or as a standalone word
                # so short names like "Ina" don't match inside words like "original" or "finally".
                $effectRefPattern = "(?i)(<[^>]*\b$escapedTerm[^>]*>|\b$escapedTerm\b)"
                if ($name -match $nameTagPattern) {
                    [void]$reasons.Add("Name")
                }
                if ($tags -match $nameTagPattern) {
                    [void]$reasons.Add("Tag")
                }
                if ($text -match $effectRefPattern) {
                    [void]$reasons.Add("Effect")
                }

                if ($reasons.Count -gt 0) {
                    $key = $cardId.ToUpper()
                    if (-not $matched.ContainsKey($key)) {
                        $displayName = ($name -replace "\r?\n", " ").Trim()
                        if ($displayName -match "\((.*?)\)") {
                            $displayName = $Matches[1].Trim()
                        }
                        $matched[$key] = [PSCustomObject]@{
                            CardId  = $cardId
                            Name    = $displayName
                            Reasons = ($reasons -join ", ")
                        }
                    }
                }
            }
        }
        finally {
            $parser.Close()
        }
    }

    if ($matched.Count -eq 0) {
        Write-Host ""
        Write-Host "No cards matched '$term'." -ForegroundColor Yellow
        return
    }

    $safeName = ($term -replace '[\\/:*?"<>|]', '_').Trim()
    if ([string]::IsNullOrWhiteSpace($safeName)) { $safeName = "search" }

    if ([string]::IsNullOrWhiteSpace($CustomOutDir)) {
        $desktop = [Environment]::GetFolderPath("Desktop")
        $destDir = Join-Path (Join-Path $desktop "HoloDeck Cards") $safeName
    } else {
        $destDir = $CustomOutDir
    }

    if (-not (Test-Path $destDir)) {
        New-Item -ItemType Directory -Path $destDir -Force | Out-Null
    }

    $copiedFiles = @{}
    $missingImages = New-Object System.Collections.ArrayList
    $sortedKeys = $matched.Keys | Sort-Object

    Write-Host ""
    Write-Host "Matched $($matched.Count) unique card(s) for '$term':" -ForegroundColor Cyan

    foreach ($key in $sortedKeys) {
        $entry = $matched[$key]
        $foundForCard = $false

        if ($ImageIndex.ContainsKey($key)) {
            $candidates = $ImageIndex[$key]
            foreach ($img in $candidates) {
                if (-not $AltArts -and $img.IsAlt) { continue }
                if (-not $copiedFiles.ContainsKey($img.FileName.ToLower())) {
                    Copy-Item -Path $img.FullPath -Destination (Join-Path $destDir $img.FileName) -Force
                    $copiedFiles[$img.FileName.ToLower()] = $true
                }
                $foundForCard = $true
            }
        }

        if ($foundForCard) {
            Write-Host ("  [OK] {0,-12} {1} ({2})" -f $entry.CardId, $entry.Name, $entry.Reasons) -ForegroundColor Green
        } else {
            [void]$missingImages.Add($entry.CardId)
            Write-Host ("  [--] {0,-12} {1} ({2}) - no local image found" -f $entry.CardId, $entry.Name, $entry.Reasons) -ForegroundColor DarkYellow
        }
    }

    Write-Host ""
    Write-Host "Copied $($copiedFiles.Count) image file(s) to:" -ForegroundColor White
    Write-Host "  $destDir" -ForegroundColor Cyan
    if ($missingImages.Count -gt 0) {
        Write-Host "Missing local images for: $($missingImages -join ', ')" -ForegroundColor DarkYellow
    }
    Write-Host "Folder contains only image files so you can Ctrl+A and drag straight into CapCut." -ForegroundColor Gray

    if (-not $SkipOpen) {
        Start-Process explorer.exe -ArgumentList "`"$destDir`""
    }
}

Write-Host "Indexing card images in $ImagesDir ..." -ForegroundColor Gray
$imgIndex = Get-CardImageIndex -Root $ImagesDir
Write-Host "Indexed $($imgIndex.Count) card IDs." -ForegroundColor Gray

if (-not [string]::IsNullOrWhiteSpace($Query)) {
    Search-Cards -SearchTerm $Query -AltArts:$IncludeAltArts -CustomOutDir $OutDir -SkipOpen:$NoOpen -ImageIndex $imgIndex
    exit 0
}

Write-Host ""
Write-Host "=== HoloDeck Card Asset Grabber ===" -ForegroundColor Cyan
while ($true) {
    Write-Host ""
    $inputQuery = Read-Host "Search keyword (name, tag, or effect; blank to quit)"
    if ([string]::IsNullOrWhiteSpace($inputQuery)) { break }

    $altInput = Read-Host "Include alt arts / parallel rarities? (y/N)"
    $wantAlt = ($altInput.Trim().ToLower() -eq "y" -or $altInput.Trim().ToLower() -eq "yes")

    Search-Cards -SearchTerm $inputQuery -AltArts:$wantAlt -CustomOutDir $OutDir -SkipOpen:$NoOpen -ImageIndex $imgIndex
}
