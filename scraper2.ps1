# ============================================================
# german.net Exercises Scraper v2
# ============================================================
param()

$baseUrl   = "https://german.net"
$appDir    = "c:\Users\Arnau\OneDrive - Universitat Politècnica de Catalunya\Escritorio\German\german-app"
$cookieJar = "$appDir\cookies3.txt"
$dataDir   = "$appDir\data"
$ua        = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"

# Remove old cookie jar
if (Test-Path $cookieJar) { Remove-Item $cookieJar -Force }

function Invoke-Get($url) {
    $tmp = [System.IO.Path]::GetTempFileName() + ".html"
    $args = @("-s","-L","-b",$cookieJar,"-c",$cookieJar,"-A",$ua,"-o",$tmp,$url)
    & curl.exe @args 2>$null
    if (Test-Path $tmp) {
        $content = [System.IO.File]::ReadAllText($tmp, [System.Text.Encoding]::UTF8)
        Remove-Item $tmp -Force
        return $content
    }
    return ""
}

function Strip-Html($s) {
    return [regex]::Replace($s, '<[^>]+>', '').Trim()
}

# --- LOGIN ---
Write-Host "Logging in..." -ForegroundColor Cyan
& curl.exe -s -c $cookieJar -b $cookieJar `
    -d "username=mexar80540%40forims.com&password=Hola1234" `
    -A $ua -X POST "$baseUrl/ajax/login.php" -o NUL 2>$null
Write-Host "Login done" -ForegroundColor Green

# Verify login
$accountPage = Invoke-Get "$baseUrl/account/"
if ($accountPage -match "logout|Sign out|Cerrar") {
    Write-Host "Login verified OK" -ForegroundColor Green
} else {
    Write-Host "WARNING: login may have failed" -ForegroundColor Red
}

# --- CATEGORIES ---
$categories = @(
    @{slug="tenses";                name="Tenses and Moods"},
    @{slug="verbs";                 name="Verbs and Conjugation"},
    @{slug="cases";                 name="Cases and Declension"},
    @{slug="nouns";                 name="Nouns and Articles"},
    @{slug="adjectives";            name="Adjectives"},
    @{slug="numbers";               name="Numbers"},
    @{slug="pronouns";              name="Pronouns"},
    @{slug="adverbs";               name="Adverbs"},
    @{slug="prepositions";          name="Prepositions"},
    @{slug="conjunctions";          name="Conjunctions"},
    @{slug="sentence-construction"; name="Sentence Construction"},
    @{slug="passive-voice";         name="Passive Voice"}
)

$allData = [System.Collections.Generic.List[object]]::new()

foreach ($cat in $categories) {
    Write-Host "`n== $($cat.name) ==" -ForegroundColor Yellow
    $catHtml = Invoke-Get "$baseUrl/exercises/$($cat.slug)/"

    # Find topic slugs from links like ../../exercises/tenses/simple-past/
    $topicSlugs = [regex]::Matches($catHtml, [regex]::Escape('../../exercises/' + $cat.slug + '/') + '([^/"]+)/')
    $slugSet = [System.Collections.Generic.HashSet[string]]::new()
    foreach ($m in $topicSlugs) { [void]$slugSet.Add($m.Groups[1].Value) }

    $catObj = [ordered]@{
        category = $cat.name
        slug     = $cat.slug
        topics   = [System.Collections.Generic.List[object]]::new()
    }

    foreach ($tSlug in $slugSet) {
        Write-Host "  Topic: $tSlug" -ForegroundColor Cyan
        $topicUrl  = "$baseUrl/exercises/$($cat.slug)/$tSlug/"
        $topicHtml = Invoke-Get $topicUrl
        if (-not $topicHtml) { Write-Host "    (empty page)" -ForegroundColor Red; continue }

        # Topic title from h1
        $h1 = [regex]::Match($topicHtml, '<h1[^>]*>(.*?)</h1>', [System.Text.RegularExpressions.RegexOptions]::Singleline)
        $topicTitle = if ($h1.Success) { Strip-Html $h1.Groups[1].Value } else { $tSlug }

        # Find free sheet links: <a href="...#exercise" class="topic-sheet">
        # Pattern: href="../../../exercises/tenses/simple-past/#exercise" or href="../../exercises/..."
        $freeSheets = [regex]::Matches($topicHtml, '<a href="([^"]*/' + [regex]::Escape($tSlug) + '/[^"]*)"[^>]*class="[^"]*topic-sheet[^"]*"')
        $sheetUrlSet = [System.Collections.Generic.List[string]]::new()
        foreach ($m in $freeSheets) {
            $href = $m.Groups[1].Value -replace '#exercise',''
            # Normalize to absolute
            if ($href -match '^/') { $href = $baseUrl + $href }
            elseif ($href -match '^\.\.') {
                $href = "$baseUrl/exercises/$($cat.slug)/$tSlug/"
            }
            if (-not $sheetUrlSet.Contains($href)) { $sheetUrlSet.Add($href) }
        }

        # If no free sub-sheets found, the topic page itself is the exercise
        if ($sheetUrlSet.Count -eq 0) { $sheetUrlSet.Add($topicUrl) }

        $topicObj = [ordered]@{
            title  = $topicTitle
            slug   = $tSlug
            sheets = [System.Collections.Generic.List[object]]::new()
        }

        foreach ($sheetUrl in $sheetUrlSet) {
            $pageHtml = Invoke-Get $sheetUrl
            if (-not $pageHtml) { continue }

            # Sheet title
            $stMatch = [regex]::Match($pageHtml, '<h2 class="worksheet-title">(.*?)</h2>', [System.Text.RegularExpressions.RegexOptions]::Singleline)
            $sheetTitle = if ($stMatch.Success) { Strip-Html $stMatch.Groups[1].Value } else { $topicTitle }

            # Questions: each <div class="question">
            $questions = [System.Collections.Generic.List[object]]::new()
            $qPattern  = '<div class="question">(.*?)</div>\s*</div>'
            $qMatches  = [regex]::Matches($pageHtml, $qPattern, [System.Text.RegularExpressions.RegexOptions]::Singleline)

            foreach ($qm in $qMatches) {
                $block = $qm.Groups[1].Value

                # Question number
                $numM = [regex]::Match($block, '<span class="question__num">(\d+)</span>')
                $num  = if ($numM.Success) { [int]$numM.Groups[1].Value } else { 0 }

                # Hints
                $hintM  = [regex]::Match($block, '<span class="question__hint">\(?(.*?)\)?</span>', [System.Text.RegularExpressions.RegexOptions]::Singleline)
                $hints  = if ($hintM.Success) {
                    $hintM.Groups[1].Value -split '\s*/\s*' | ForEach-Object { $_.Trim() } | Where-Object { $_ }
                } else { @() }

                # question body
                $bodyM = [regex]::Match($block, '<div class="question__body">(.*?)</div>', [System.Text.RegularExpressions.RegexOptions]::Singleline)
                $body  = $bodyM.Groups[1].Value

                # Remove hint span from body
                $body = [regex]::Replace($body, '<span class="question__hint">.*?</span>', '', [System.Text.RegularExpressions.RegexOptions]::Singleline)

                # Build parts: split by <input ...> tags, replace with ___
                $parts   = [regex]::Split($body, '<input[^>]+/?>') | ForEach-Object { Strip-Html $_ } | Where-Object { $_.Trim() }
                $blanks  = ([regex]::Matches($body, '<input[^>]+/?>').Count)
                $sentence = ""
                for ($pi = 0; $pi -lt $parts.Count; $pi++) {
                    $sentence += $parts[$pi]
                    if ($pi -lt $blanks) { $sentence += " ___ " }
                }
                $sentence = [regex]::Replace($sentence.Trim(), '\s{2,}', ' ')

                $questions.Add([ordered]@{
                    num      = $num
                    sentence = $sentence
                    hints    = @($hints)
                    blanks   = $blanks
                })
            }

            if ($questions.Count -gt 0) {
                $topicObj.sheets.Add([ordered]@{
                    title     = $sheetTitle
                    url       = $sheetUrl
                    questions = $questions
                })
                Write-Host "    ✓ '$sheetTitle' — $($questions.Count) questions" -ForegroundColor Green
            }
        }

        if ($topicObj.sheets.Count -gt 0) {
            $catObj.topics.Add($topicObj)
        }
    }

    $allData.Add($catObj)
}

# Save JSON
$json = $allData | ConvertTo-Json -Depth 15
$json | Out-File -FilePath "$dataDir\exercises.json" -Encoding UTF8
Write-Host "`nDone! Saved to $dataDir\exercises.json" -ForegroundColor Magenta
$allData | ForEach-Object {
    Write-Host "  $($_.category): $($_.topics.Count) topics"
}
