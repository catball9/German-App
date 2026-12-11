# ============================================================
# german.net Exercises Scraper v3 — handles fill-in AND multiple-choice
# ============================================================
param()

$baseUrl   = "https://german.net"
$appDir    = "c:\Users\Arnau\OneDrive - Universitat Politècnica de Catalunya\Escritorio\German\german-app"
$cookieJar = "$appDir\cookies3.txt"
$dataDir   = "$appDir\data"
$ua        = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"

if (Test-Path $cookieJar) { Remove-Item $cookieJar -Force }

function Invoke-Get($url) {
    $tmp = [System.IO.Path]::GetTempFileName() + ".html"
    & curl.exe -s -L -b $cookieJar -c $cookieJar -A $ua -o $tmp $url 2>$null
    if (Test-Path $tmp) {
        $c = [System.IO.File]::ReadAllText($tmp, [System.Text.Encoding]::UTF8)
        Remove-Item $tmp -Force; return $c
    }
    return ""
}

function Strip-Html($s) { [regex]::Replace($s,'<[^>]+>','').Trim() }

function Decode-Html($s) {
    $s = $s -replace '&amp;','&' -replace '&lt;','<' -replace '&gt;','>' -replace '&quot;','"' -replace '&#39;',"'" -replace '&nbsp;',' '
    return $s
}

# --- LOGIN ---
Write-Host "Logging in..." -ForegroundColor Cyan
& curl.exe -s -c $cookieJar -b $cookieJar -A $ua `
    -d "username=mexar80540%40forims.com&password=Hola1234" `
    -X POST "$baseUrl/ajax/login.php" -o NUL 2>$null
Write-Host "Login done" -ForegroundColor Green

# --- Parse FILL-IN question (input blanks) ---
function Parse-FillIn($block) {
    $hintM = [regex]::Match($block, '<span class="question__hint">\(?(.*?)\)?</span>', [System.Text.RegularExpressions.RegexOptions]::Singleline)
    $hints = if ($hintM.Success) { $hintM.Groups[1].Value -split '\s*/\s*' | ForEach-Object { $_.Trim() } | Where-Object { $_ } } else { @() }

    $bodyM = [regex]::Match($block, '<div class="question__body">(.*?)</div>', [System.Text.RegularExpressions.RegexOptions]::Singleline)
    $body  = $bodyM.Groups[1].Value
    $body  = [regex]::Replace($body, '<span class="question__hint">.*?</span>', '', [System.Text.RegularExpressions.RegexOptions]::Singleline)

    $parts   = [regex]::Split($body, '<input[^>]+/?>') | ForEach-Object { Strip-Html $_ } | ForEach-Object { Decode-Html $_ }
    $blanks  = ([regex]::Matches($body, '<input[^>]+/?>')).Count
    $sentence = ""
    for ($pi = 0; $pi -lt $parts.Count; $pi++) {
        $p = $parts[$pi].Trim()
        if ($p) { $sentence += $p + " " }
        if ($pi -lt $blanks) { $sentence += "___ " }
    }

    return @{
        type     = "fill-in"
        sentence = $sentence.Trim()
        hints    = @($hints)
        blanks   = $blanks
    }
}

# --- Parse MULTIPLE CHOICE question (select dropdowns) ---
function Parse-MC($block) {
    $sentM = [regex]::Match($block, '<p class="question-mc__sentence">(.*?)</p>', [System.Text.RegularExpressions.RegexOptions]::Singleline)
    $sent  = $sentM.Groups[1].Value

    # Extract options from each <select>
    $options = [System.Collections.Generic.List[object]]::new()
    $selectMatches = [regex]::Matches($sent, '<select[^>]+name="([^"]+)"[^>]*>(.*?)</select>', [System.Text.RegularExpressions.RegexOptions]::Singleline)
    foreach ($sm in $selectMatches) {
        $selName = $sm.Groups[1].Value
        $selBody = $sm.Groups[2].Value
        $opts    = [regex]::Matches($selBody, '<option value="(\d+)">(.*?)</option>', [System.Text.RegularExpressions.RegexOptions]::Singleline)
        $optList = @()
        foreach ($o in $opts) { $optList += Decode-Html (Strip-Html $o.Groups[2].Value) }
        $options.Add(@{ name=$selName; options=$optList })
    }

    # Build sentence with ___ placeholders
    $sentence = [regex]::Replace($sent, '<select[^>]*>.*?</select>', '___', [System.Text.RegularExpressions.RegexOptions]::Singleline)
    $sentence = Decode-Html (Strip-Html $sentence)
    $sentence = [regex]::Replace($sentence.Trim(), '\s{2,}', ' ')

    return @{
        type     = "multiple-choice"
        sentence = $sentence
        options  = $options
        blanks   = $options.Count
    }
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

    # Find topic slugs from links like ../../exercises/SLUG/TOPIC/
    $topicSlugs = [regex]::Matches($catHtml, [regex]::Escape('../../exercises/' + $cat.slug + '/') + '([^/"]+)/')
    $slugSet = [System.Collections.Generic.HashSet[string]]::new()
    foreach ($m in $topicSlugs) { [void]$slugSet.Add($m.Groups[1].Value) }

    # Also look for /exercises/SLUG/TOPIC/ pattern (absolute paths)
    $topicSlugs2 = [regex]::Matches($catHtml, '"/exercises/' + $cat.slug + '/([^/"]+)/"')
    foreach ($m in $topicSlugs2) { [void]$slugSet.Add($m.Groups[1].Value) }

    $catObj = [ordered]@{
        category = $cat.name
        slug     = $cat.slug
        topics   = [System.Collections.Generic.List[object]]::new()
    }

    foreach ($tSlug in $slugSet) {
        Write-Host "  Topic: $tSlug" -ForegroundColor Cyan
        $topicUrl  = "$baseUrl/exercises/$($cat.slug)/$tSlug/"
        $topicHtml = Invoke-Get $topicUrl
        if (-not $topicHtml) { continue }

        $h1 = [regex]::Match($topicHtml, '<h1[^>]*>(.*?)</h1>', [System.Text.RegularExpressions.RegexOptions]::Singleline)
        $topicTitle = if ($h1.Success) { Decode-Html (Strip-Html $h1.Groups[1].Value) } else { $tSlug }

        # This page IS the exercise page (sheets 2+ are premium)
        $sheetUrls = [System.Collections.Generic.List[string]]::new()
        $sheetUrls.Add($topicUrl)

        $topicObj = [ordered]@{
            title  = $topicTitle
            slug   = $tSlug
            sheets = [System.Collections.Generic.List[object]]::new()
        }

        foreach ($sheetUrl in $sheetUrls) {
            $pageHtml = Invoke-Get $sheetUrl
            if (-not $pageHtml) { continue }

            $stM = [regex]::Match($pageHtml, '<h2 class="worksheet-title">(.*?)</h2>', [System.Text.RegularExpressions.RegexOptions]::Singleline)
            $sheetTitle = if ($stM.Success) { Decode-Html (Strip-Html $stM.Groups[1].Value) } else { $topicTitle }

            $questions = [System.Collections.Generic.List[object]]::new()

            # Try fill-in questions first
            $fillInMatches = [regex]::Matches($pageHtml, '<div class="question">(.*?)</div>\s*</div>', [System.Text.RegularExpressions.RegexOptions]::Singleline)
            foreach ($qm in $fillInMatches) {
                $block = $qm.Groups[1].Value
                $numM  = [regex]::Match($block, '<span class="question__num">(\d+)</span>')
                $num   = if ($numM.Success) { [int]$numM.Groups[1].Value } else { 0 }
                $parsed = Parse-FillIn $block
                $parsed["num"] = $num
                $questions.Add([ordered]@{
                    num      = $num
                    type     = $parsed.type
                    sentence = $parsed.sentence
                    hints    = $parsed.hints
                    blanks   = $parsed.blanks
                })
            }

            # Try multiple-choice questions
            $mcMatches = [regex]::Matches($pageHtml, '<div class="question-mc">(.*?)</div>\s*</div>', [System.Text.RegularExpressions.RegexOptions]::Singleline)
            foreach ($qm in $mcMatches) {
                $block = $qm.Groups[1].Value
                $numM  = [regex]::Match($block, '<span class="question__num">(\d+)</span>')
                $num   = if ($numM.Success) { [int]$numM.Groups[1].Value } else { 0 }
                $parsed = Parse-MC $block
                $questions.Add([ordered]@{
                    num      = $num
                    type     = $parsed.type
                    sentence = $parsed.sentence
                    options  = $parsed.options
                    blanks   = $parsed.blanks
                })
            }

            if ($questions.Count -gt 0) {
                $topicObj.sheets.Add([ordered]@{
                    title     = $sheetTitle
                    url       = $sheetUrl
                    questions = $questions
                })
                Write-Host "    ✓ '$sheetTitle' — $($questions.Count) Qs ($($questions[0].type))" -ForegroundColor Green
            }
        }

        if ($topicObj.sheets.Count -gt 0) { $catObj.topics.Add($topicObj) }
    }

    $allData.Add($catObj)
}

$json = $allData | ConvertTo-Json -Depth 15
$json | Out-File -FilePath "$dataDir\exercises.json" -Encoding UTF8
Write-Host "`n✅ Done! Saved to $dataDir\exercises.json" -ForegroundColor Magenta
$total = 0
$allData | ForEach-Object {
    $t = $_.topics.Count
    $q = 0; $_.topics | ForEach-Object { $_.sheets | ForEach-Object { $q += $_.questions.Count } }
    Write-Host "  $($_.category): $t topics, $q questions"
    $total += $q
}
Write-Host "TOTAL: $total questions" -ForegroundColor Cyan
