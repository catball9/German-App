# ============================================================
# german.net Exercises Scraper v4 — FINAL, correct sentence parser
# ============================================================
param()
$baseUrl   = "https://german.net"
$appDir    = "c:\Users\Arnau\OneDrive - Universitat Politècnica de Catalunya\Escritorio\German\german-app"
$cookieJar = "$appDir\cookies4.txt"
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
    $s = $s -replace '&amp;','&' -replace '&lt;','<' -replace '&gt;','>' `
            -replace '&quot;','"' -replace '&#39;',"'" -replace '&nbsp;',' '
    return $s
}
function Clean($s) { Decode-Html ([regex]::Replace([regex]::Replace($s.Trim(), '\s{2,}', ' '),'<[^>]+>','')) }

# LOGIN
Write-Host "Logging in..." -ForegroundColor Cyan
& curl.exe -s -c $cookieJar -b $cookieJar -A $ua -d "username=mexar80540%40forims.com&password=Hola1234" -X POST "$baseUrl/ajax/login.php" -o NUL 2>$null
Write-Host "OK" -ForegroundColor Green

# PARSE FILL-IN QUESTION
function Parse-FillIn($block) {
    $numM   = [regex]::Match($block, '<span class="question__num">(\d+)</span>')
    $num    = if ($numM.Success) { [int]$numM.Groups[1].Value } else { 0 }
    $hintM  = [regex]::Match($block, '<span class="question__hint">\(?(.*?)\)?</span>', 'Singleline')
    $hints  = if ($hintM.Success) { @($hintM.Groups[1].Value -split '\s*/\s*' | ForEach-Object { $_.Trim() } | Where-Object { $_ }) } else { @() }
    $bodyM  = [regex]::Match($block, '<div class="question__body">(.*)', 'Singleline')
    $body   = if ($bodyM.Success) { $bodyM.Groups[1].Value } else { $block }
    $body   = [regex]::Replace($body, '<span class="question__hint">.*?</span>', '', 'Singleline')
    $body2  = [regex]::Replace($body, '<input[^>]+/?>', ' ___ ')
    $sent   = Decode-Html ([regex]::Replace($body2, '<[^>]+>', ''))
    $sent   = [regex]::Replace($sent.Trim(), '\s{2,}', ' ')
    $blanks = ([regex]::Matches($body, '<input[^>]+/?>')).Count
    return [ordered]@{ num=$num; type="fill-in"; sentence=$sent; hints=@($hints); blanks=$blanks }
}

# PARSE MULTIPLE CHOICE QUESTION
function Parse-MC($block) {
    $numM    = [regex]::Match($block, '<span class="question__num">(\d+)</span>')
    $num     = if ($numM.Success) { [int]$numM.Groups[1].Value } else { 0 }
    $sentM   = [regex]::Match($block, '<p class="question-mc__sentence">(.*?)</p>', 'Singleline')
    $sent    = $sentM.Groups[1].Value
    $options = [System.Collections.Generic.List[object]]::new()
    $selMs   = [regex]::Matches($sent, '<select[^>]+name="([^"]+)"[^>]*>(.*?)</select>', 'Singleline')
    foreach ($sm in $selMs) {
        $optMs = [regex]::Matches($sm.Groups[2].Value, '<option value="(\d+)">(.*?)</option>', 'Singleline')
        $optList = @($optMs | ForEach-Object { Decode-Html (Strip-Html $_.Groups[2].Value) })
        $options.Add([ordered]@{ name=$sm.Groups[1].Value; options=$optList })
    }
    $sent2 = [regex]::Replace($sent, '<select[^>]*>.*?</select>', ' ___ ', 'Singleline')
    $sent3 = Decode-Html ([regex]::Replace($sent2, '<[^>]+>', ''))
    $sent3 = [regex]::Replace($sent3.Trim(), '\s{2,}', ' ')
    return [ordered]@{ num=$num; type="multiple-choice"; sentence=$sent3; options=$options; blanks=$options.Count }
}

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
    @{slug="sentences";             name="Sentence Construction"},
    @{slug="passive";               name="Passive Voice"}
)

$allData = [System.Collections.Generic.List[object]]::new()
$grandTotal = 0

foreach ($cat in $categories) {
    Write-Host "`n== $($cat.name) ==" -ForegroundColor Yellow
    $catHtml = Invoke-Get "$baseUrl/exercises/$($cat.slug)/"

    # Find topic slugs
    $slugSet = [System.Collections.Generic.HashSet[string]]::new()
    [regex]::Matches($catHtml, [regex]::Escape('../../exercises/' + $cat.slug + '/') + '([^/"]+)/') |
        ForEach-Object { [void]$slugSet.Add($_.Groups[1].Value) }
    [regex]::Matches($catHtml, '"/exercises/' + $cat.slug + '/([^/"]+)/"') |
        ForEach-Object { [void]$slugSet.Add($_.Groups[1].Value) }

    $catObj = [ordered]@{ category=$cat.name; slug=$cat.slug; topics=[System.Collections.Generic.List[object]]::new() }

    foreach ($tSlug in $slugSet) {
        $topicUrl  = "$baseUrl/exercises/$($cat.slug)/$tSlug/"
        $pageHtml  = Invoke-Get $topicUrl
        if (-not $pageHtml) { continue }

        $h1M = [regex]::Match($pageHtml, '<h1[^>]*>(.*?)</h1>', 'Singleline')
        $topicTitle = if ($h1M.Success) { Decode-Html (Strip-Html $h1M.Groups[1].Value) } else { $tSlug }

        $stM = [regex]::Match($pageHtml, '<h2 class="worksheet-title">(.*?)</h2>', 'Singleline')
        $sheetTitle = if ($stM.Success) { Decode-Html (Strip-Html $stM.Groups[1].Value) } else { $topicTitle }

        $questions = [System.Collections.Generic.List[object]]::new()

        # Fill-in
        [regex]::Matches($pageHtml, '<div class="question">(.*?)</div>\s*</div>', 'Singleline') |
            ForEach-Object { $q = Parse-FillIn $_.Groups[1].Value; $questions.Add($q) }

        # Multiple-choice
        [regex]::Matches($pageHtml, '<div class="question-mc">(.*?)</div>\s*</div>', 'Singleline') |
            ForEach-Object { $q = Parse-MC $_.Groups[1].Value; $questions.Add($q) }

        if ($questions.Count -eq 0) { continue }

        $topicObj = [ordered]@{
            title  = $topicTitle
            slug   = $tSlug
            sheets = @( [ordered]@{ title=$sheetTitle; url=$topicUrl; questions=$questions } )
        }
        $catObj.topics.Add($topicObj)
        $grandTotal += $questions.Count
        $type = $questions[0].type
        $sample = if ($questions[0].sentence.Length -gt 60) { $questions[0].sentence.Substring(0,60) + "..." } else { $questions[0].sentence }
        Write-Host "  ✓ $tSlug ($($questions.Count) Qs, $type): $sample" -ForegroundColor Green
    }

    $allData.Add($catObj)
}

$allData | ConvertTo-Json -Depth 15 | Out-File -FilePath "$dataDir\exercises.json" -Encoding UTF8
Write-Host "`n✅ TOTAL: $grandTotal questions" -ForegroundColor Cyan
$allData | ForEach-Object {
    $q=0; $_.topics | ForEach-Object { $q += $_.sheets[0].questions.Count }
    Write-Host "  $($_.category): $($_.topics.Count) topics, $q Qs"
}
