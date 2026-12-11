# ============================================================
# Enrich data/exercises.json with exact solutions via POST go=1
# ============================================================
$appDir  = "c:\Users\Arnau\OneDrive - Universitat Politècnica de Catalunya\Escritorio\German\german-app"
$jsonPath = "$appDir\data\exercises.json"
$ua = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"

$raw = [System.IO.File]::ReadAllText($jsonPath, [System.Text.Encoding]::UTF8)
$data = $raw | ConvertFrom-Json

function Decode-Html($s) {
    $s -replace '&amp;','&' -replace '&lt;','<' -replace '&gt;','>' `
       -replace '&quot;','"' -replace '&#39;',"'" -replace '&nbsp;',' '
}

$totalSheets = 0
$totalAnswers = 0

foreach ($cat in $data) {
    Write-Host "`n== $($cat.category) ==" -ForegroundColor Yellow
    foreach ($topic in $cat.topics) {
        foreach ($sheet in $topic.sheets) {
            $url = $sheet.url
            if (-not $url) { continue }
            $tmp = [System.IO.Path]::GetTempFileName() + ".html"
            & curl.exe -s -L -A $ua -d "go=1" -X POST -o $tmp $url 2>$null
            if (-not (Test-Path $tmp)) { continue }
            $html = [System.IO.File]::ReadAllText($tmp, [System.Text.Encoding]::UTF8)
            Remove-Item $tmp -Force

            # Match each question block (either question or question-mc, with optional --result class)
            $qBlocks = [regex]::Matches($html, '<div class="question(?:-mc)?[^"]*">(.*?)</div>\s*</div>', 'Singleline')
            $qi = 0
            foreach ($qb in $qBlocks) {
                if ($qi -ge $sheet.questions.Count) { break }
                $block = $qb.Groups[1].Value
                $solMs = [regex]::Matches($block, '\(solution:\s*([^)]+)\)')
                $ansList = @()
                foreach ($sm in $solMs) {
                    $ansList += (Decode-Html $sm.Groups[1].Value).Trim()
                }
                $sheet.questions[$qi] | Add-Member -NotePropertyName "answers" -NotePropertyValue $ansList -Force
                $totalAnswers += $ansList.Count
                $qi++
            }
            $totalSheets++
            Write-Host "  ✓ $($topic.slug): $qi Qs enriched" -ForegroundColor Green
        }
    }
}

$data | ConvertTo-Json -Depth 15 | Out-File -FilePath $jsonPath -Encoding UTF8
Write-Host "`n✅ Enriched $totalSheets sheets with $totalAnswers answers!" -ForegroundColor Cyan
