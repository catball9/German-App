# ============================================================
# german.net Exercises Scraper
# Logs in, crawls all free sheets, extracts Q&A into JSON
# ============================================================

$baseUrl   = "https://german.net"
$cookieJar = "$PSScriptRoot\cookies.txt"
$dataDir   = "$PSScriptRoot\data"

# --- helper: curl GET with cookies ---
function Get-Page($url) {
    $tmp = [System.IO.Path]::GetTempFileName()
    curl.exe -s -L -b $cookieJar -c $cookieJar `
        -H "User-Agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36" `
        -o $tmp $url 2>$null
    $html = Get-Content $tmp -Raw -Encoding UTF8
    Remove-Item $tmp -Force
    return $html
}

# --- login ---
Write-Host "Logging in..." -ForegroundColor Cyan
curl.exe -s -c $cookieJar -b $cookieJar `
    -d "username=mexar80540%40forims.com&password=Hola1234" `
    -X POST "$baseUrl/ajax/login.php" `
    -H "User-Agent: Mozilla/5.0" > $null
Write-Host "Login done" -ForegroundColor Green

# --- category slugs (from homepage inspection) ---
$categories = @(
    @{slug="tenses";               name="Tenses and moods"},
    @{slug="verbs";                name="Verbs and conjugation"},
    @{slug="cases";                name="Cases and declension"},
    @{slug="nouns";                name="Nouns and articles"},
    @{slug="adjectives";           name="Adjectives"},
    @{slug="numbers";              name="Numbers"},
    @{slug="pronouns";             name="Pronouns"},
    @{slug="adverbs";              name="Adverbs"},
    @{slug="prepositions";         name="Prepositions"},
    @{slug="conjunctions";         name="Conjunctions"},
    @{slug="sentence-construction";name="Sentence construction"},
    @{slug="passive-voice";        name="Passive voice"}
)

$allData = @()

foreach ($cat in $categories) {
    Write-Host "`n== Category: $($cat.name) ==" -ForegroundColor Yellow
    $catHtml = Get-Page "$baseUrl/exercises/$($cat.slug)/"

    # Find topic links: href like /exercises/tenses/simple-past/
    $topicMatches = [regex]::Matches($catHtml, 'href="(/exercises/' + $cat.slug + '/([^/"]+)/)"')
    $topicLinks = $topicMatches | ForEach-Object { $_.Groups[1].Value } | Select-Object -Unique

    $catObj = @{
        category = $cat.name
        slug     = $cat.slug
        topics   = @()
    }

    foreach ($tLink in $topicLinks) {
        $topicSlug = ($tLink -split '/')[-2]
        Write-Host "  Topic: $topicSlug" -ForegroundColor Cyan
        $topicHtml = Get-Page "$baseUrl$tLink"

        # Extract topic title from h1 or page-hero
        $titleMatch = [regex]::Match($topicHtml, '<h1[^>]*>(.*?)</h1>')
        $topicTitle = if ($titleMatch.Success) { [regex]::Replace($titleMatch.Groups[1].Value, '<[^>]+>', '').Trim() } else { $topicSlug }

        # Find free sheet links: <a href="...exercise..." class="...topic-sheet...">
        # Free sheets have an <a> tag; premium ones are <span>
        $sheetMatches = [regex]::Matches($topicHtml, '<a href="(/exercises/' + $cat.slug + '/' + $topicSlug + '/[^"]*#exercise)"')
        $sheetLinks = $sheetMatches | ForEach-Object { $_.Groups[1].Value } | Select-Object -Unique

        # Also check direct sheet URLs (no #exercise)
        $sheetMatches2 = [regex]::Matches($topicHtml, '<a href="(/exercises/' + $cat.slug + '/' + $topicSlug + '/)"[^>]*class="[^"]*topic-sheet[^"]*"')
        $sheetLinks += $sheetMatches2 | ForEach-Object { $_.Groups[1].Value } | Select-Object -Unique
        $sheetLinks = $sheetLinks | Select-Object -Unique

        # If no sheet links found directly, the topic page IS the exercise page
        if ($sheetLinks.Count -eq 0) {
            $sheetLinks = @($tLink)
        }

        $topicObj = @{
            title  = $topicTitle
            slug   = $topicSlug
            sheets = @()
        }

        foreach ($sLink in $sheetLinks) {
            $cleanLink = $sLink -replace '#exercise',''
            $pageHtml = Get-Page "$baseUrl$cleanLink"

            # Extract sheet title
            $sheetTitleMatch = [regex]::Match($pageHtml, '<h2 class="worksheet-title">(.*?)</h2>')
            $sheetTitle = if ($sheetTitleMatch.Success) { [regex]::Replace($sheetTitleMatch.Groups[1].Value, '<[^>]+>', '').Trim() } else { "Sheet" }

            # Extract questions: <div class="question">
            $questions = @()
            $qBlocks = [regex]::Matches($pageHtml, '<div class="question">(.*?)</div>\s*</div>', [System.Text.RegularExpressions.RegexOptions]::Singleline)

            foreach ($qBlock in $qBlocks) {
                $block = $qBlock.Groups[1].Value

                # question number
                $numMatch = [regex]::Match($block, '<span class="question__num">(\d+)</span>')
                $num = if ($numMatch.Success) { [int]$numMatch.Groups[1].Value } else { 0 }

                # Build sentence: collect text spans and blank placeholders
                # Remove hint span first
                $hintMatch = [regex]::Match($block, '<span class="question__hint">\((.*?)\)</span>')
                $hints = if ($hintMatch.Success) { $hintMatch.Groups[1].Value -split '\s*/\s*' | ForEach-Object { $_.Trim() } } else { @() }

                $bodyMatch = [regex]::Match($block, '<div class="question__body">(.*?)</div>', [System.Text.RegularExpressions.RegexOptions]::Singleline)
                $body = $bodyMatch.Groups[1].Value

                # Remove hint span
                $body = [regex]::Replace($body, '<span class="question__hint">.*?</span>', '', [System.Text.RegularExpressions.RegexOptions]::Singleline)

                # Build parts array: alternate spans and inputs
                $parts = @()
                $blanks = 0
                # Split by input tags
                $segments = [regex]::Split($body, '<input[^>]+>')
                $inputMatches = [regex]::Matches($body, '<input[^>]+name="([^"]+)"')

                for ($i = 0; $i -lt $segments.Count; $i++) {
                    $text = [regex]::Replace($segments[$i], '<[^>]+>', '').Trim()
                    if ($text -ne '') { $parts += $text }
                    if ($i -lt $inputMatches.Count) {
                        $parts += "___"
                        $blanks++
                    }
                }

                $sentence = $parts -join ' '
                $sentence = [regex]::Replace($sentence, '\s+', ' ').Trim()

                $questions += @{
                    num      = $num
                    sentence = $sentence
                    hints    = $hints
                    blanks   = $blanks
                }
            }

            # Extract solutions from the solution section
            $solutions = @{}
            $solSection = [regex]::Match($pageHtml, '<div[^>]*class="[^"]*solution[^"]*"[^>]*>(.*?)</div>', [System.Text.RegularExpressions.RegexOptions]::Singleline)
            if ($solSection.Success) {
                $solItems = [regex]::Matches($solSection.Groups[1].Value, '<span[^>]*class="[^"]*solution-item[^"]*"[^>]*>(.*?)</span>', [System.Text.RegularExpressions.RegexOptions]::Singleline)
                foreach ($si in $solItems) {
                    $siHtml = $si.Groups[1].Value
                    $siNum  = [regex]::Match($siHtml, '(\d+)\.')
                    $siAns  = [regex]::Replace($siHtml, '<[^>]+>', '').Trim() -replace '^\d+\.\s*',''
                    if ($siNum.Success) { $solutions[$siNum.Groups[1].Value] = $siAns }
                }
            }

            # Also try data-solution or data-correct attributes on inputs
            $inputSols = [regex]::Matches($pageHtml, '<input[^>]+name="(input\d+[ab]?)"[^>]+data-(?:solution|correct)="([^"]+)"')
            foreach ($is in $inputSols) {
                $solutions[$is.Groups[1].Value] = $is.Groups[2].Value
            }

            if ($questions.Count -gt 0) {
                $topicObj.sheets += @{
                    title     = $sheetTitle
                    url       = "$baseUrl$cleanLink"
                    questions = $questions
                    solutions = $solutions
                }
                Write-Host "    Sheet: '$sheetTitle' — $($questions.Count) questions" -ForegroundColor Green
            }
        }

        if ($topicObj.sheets.Count -gt 0) {
            $catObj.topics += $topicObj
        }
    }

    $allData += $catObj
}

# Save JSON
$json = $allData | ConvertTo-Json -Depth 10 -Compress:$false
$outFile = "$dataDir\exercises.json"
$json | Out-File -FilePath $outFile -Encoding UTF8
Write-Host "`nSaved $($allData.Count) categories to $outFile" -ForegroundColor Magenta
