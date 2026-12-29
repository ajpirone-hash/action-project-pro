@echo off
rem PullEmails - saves copies of emails from classic Outlook to Documents\Pulled Emails.
rem It only reads your mailbox. It never deletes, moves, sends or changes an email.
setlocal
title Pull Emails
set "PULLEMAILS_FILE=%~f0"
powershell -NoProfile -Command "$t=[IO.File]::ReadAllText($env:PULLEMAILS_FILE); & ([scriptblock]::Create($t.Substring($t.LastIndexOf('#POWERSHELL-BELOW#'))))"
echo.
pause
exit /b

#POWERSHELL-BELOW#
$ErrorActionPreference = 'Stop'

function Get-SafeName([string]$text, [int]$max) {
    $name = ($text -replace '[\x00-\x1f<>:"/\\|?*]', ' ') -replace '\s+', ' '
    $name = $name.Trim(' ', '.')
    if ($name.Length -gt $max) { $name = $name.Substring(0, $max).Trim(' ', '.') }
    if (-not $name) { $name = 'untitled' }
    return $name
}

function Get-FreePath([string]$dir, [string]$name, [string]$ext) {
    $path = Join-Path $dir ($name + $ext)
    $n = 2
    while (Test-Path -LiteralPath $path) {
        $path = Join-Path $dir ("$name ($n)$ext")
        $n++
    }
    return $path
}

# Stops Excel from treating a subject such as "=1+1" as a formula.
function Get-CsvText([string]$text) {
    if ($text -match '^[=+\-@\t\r]') { return "'" + $text }
    return $text
}

function Get-MapiProperty($item, [string]$tag) {
    try { return [string]$item.PropertyAccessor.GetProperty("http://schemas.microsoft.com/mapi/proptag/$tag") }
    catch { return '' }
}

$addressCache = @{}
function Get-SenderAddress($mail) {
    $address = [string]$mail.SenderEmailAddress
    if ($mail.SenderEmailType -ne 'EX') { return $address }
    if (-not $addressCache.ContainsKey($address)) {
        $smtp = ''
        try { $smtp = [string]$mail.Sender.GetExchangeUser().PrimarySmtpAddress } catch { }
        if (-not $smtp) { $smtp = $address }
        $addressCache[$address] = $smtp
    }
    return $addressCache[$address]
}

function Save-Attachments($mail, [string]$baseName) {
    $saved = @()
    $problems = @()
    $dir = Join-Path (Join-Path $runDir 'Attachments') $baseName
    $count = $mail.Attachments.Count
    for ($i = 1; $i -le $count; $i++) {
        $label = "attachment $i"
        try {
            $att = $mail.Attachments.Item($i)
            $label = [string]$att.DisplayName
            # 1 = normal file, 5 = attached email. Others are links or embedded objects.
            if ($att.Type -ne 1 -and $att.Type -ne 5) {
                $problems += "Not a file, open the email for it: $label"
                continue
            }
            $file = [string]$att.FileName
            if (-not $file) { $file = $label }
            # Skip small pictures shown inside the message (signature logos).
            # Some have no file extension, so the attachment's own type is checked too.
            if ($att.Size -lt 20000) {
                $isPicture = $file -match '\.(png|jpe?g|gif|bmp)$'
                if (-not $isPicture) { $isPicture = (Get-MapiProperty $att '0x370E001F') -like 'image/*' }
                if ($isPicture) {
                    $cid = Get-MapiProperty $att '0x3712001F'
                    if ($cid -and ([string]$mail.HTMLBody).Contains("cid:$cid")) { continue }
                }
            }
            $file = Get-SafeName $file 200
            $ext = [IO.Path]::GetExtension($file)
            if ($ext.Length -gt 10) { $ext = '' }
            $stem = Get-SafeName $file.Substring(0, $file.Length - $ext.Length) 50
            if ($att.Type -eq 5 -and $ext -ne '.msg') { $ext = '.msg' }
            if (-not (Test-Path -LiteralPath $dir)) { [void][IO.Directory]::CreateDirectory($dir) }
            $path = Get-FreePath $dir $stem $ext
            $att.SaveAsFile($path)
            $saved += [IO.Path]::GetFileName($path)
        }
        catch { $problems += "Could not save attachment ${label}: $($_.Exception.Message)" }
    }
    return @{ Saved = $saved; Problems = $problems }
}

function Save-Mail($mail, [string]$folderPath) {
    $sender = [string]$mail.SenderName
    $address = Get-SenderAddress $mail
    $subject = [string]$mail.Subject
    if ($word) {
        $haystack = "$sender`n$address`n$subject"
        if ($haystack.IndexOf($word, [StringComparison]::OrdinalIgnoreCase) -lt 0) { return }
    }

    $id = (Get-MapiProperty $mail '0x1035001F').Trim()
    if (-not $id) { $id = [string]$mail.EntryID }
    if ($done.ContainsKey($id)) { $stats.Skipped++; return }

    if (-not (Test-Path -LiteralPath $emailDir)) { [void][IO.Directory]::CreateDirectory($emailDir) }
    $received = [datetime]$mail.ReceivedTime
    $name = Get-SafeName ('{0:yyyy-MM-dd HHmm} {1} - {2}' -f $received, $sender, $subject) 60
    $msgPath = Get-FreePath $emailDir $name '.msg'
    $mail.SaveAs($msgPath, 9)

    $atts = Save-Attachments $mail ([IO.Path]::GetFileNameWithoutExtension($msgPath))
    [pscustomobject]@{
        Date        = $received.ToString('yyyy-MM-dd HH:mm')
        Sender      = Get-CsvText $sender
        Address     = Get-CsvText $address
        To          = Get-CsvText ([string]$mail.To)
        Subject     = Get-CsvText $subject
        Attachments = Get-CsvText ($atts.Saved -join '; ')
        Folder      = Get-CsvText $folderPath
        SavedAs     = [IO.Path]::GetFileName($msgPath)
        Problems    = Get-CsvText ($atts.Problems -join '; ')
    } | Export-Csv -LiteralPath $csvPath -Append -NoTypeInformation -Encoding UTF8

    [IO.File]::AppendAllText($donePath, $id + "`r`n")
    $done[$id] = $true
    $stats.Saved++
    $stats.Attachments += $atts.Saved.Count
    $stats.Problems += $atts.Problems.Count
    Write-Host ("  {0:yyyy-MM-dd}  {1} - {2}" -f $received, $sender, $subject)
}

function Read-Folder($folder, [string]$folderPath) {
    # 0 = a mail folder. Calendar, Contacts, Tasks and Notes folders hold no emails.
    $isMail = $false
    try { $isMail = ($folder.DefaultItemType -eq 0) } catch { }
    if ($isMail) { Read-Items $folder $folderPath }
    Read-Subfolders $folder $folderPath
}

function Read-Subfolders($folder, [string]$folderPath) {
    $subCount = 0
    try { $subCount = $folder.Folders.Count } catch { }
    for ($f = 1; $f -le $subCount; $f++) {
        try {
            $sub = $folder.Folders.Item($f)
            $subId = [string]$sub.EntryID
            $subName = [string]$sub.Name
        }
        catch {
            $stats.Failed++
            Write-Host "  COULD NOT OPEN A FOLDER INSIDE ${folderPath}: $($_.Exception.Message)" -ForegroundColor Yellow
            continue
        }
        if ($skipFolders.ContainsKey($subId)) { continue }
        if ($folderPath) { $subName = "$folderPath\$subName" }
        Read-Folder $sub $subName
    }
}

function Read-Items($folder, [string]$folderPath) {
    Write-Host "Checking $folderPath"
    $stats.Folders++
    try {
        $items = $folder.Items
        $items.Sort('[ReceivedTime]', $true)
        $item = $items.GetFirst()
        while ($null -ne $item) {
            $old = $false
            try {
                # 43 = an ordinary email. Meeting requests and receipts are skipped.
                if ($item.Class -eq 43) {
                    if ([datetime]$item.ReceivedTime -lt $since) { $old = $true }
                    else { Save-Mail $item $folderPath }
                }
            }
            catch {
                $stats.Failed++
                $what = ''
                try { $what = [string]$item.Subject } catch { }
                Write-Host "  COULD NOT SAVE: $what ($($_.Exception.Message))" -ForegroundColor Yellow
            }
            if ([Runtime.InteropServices.Marshal]::IsComObject($item)) {
                [void][Runtime.InteropServices.Marshal]::ReleaseComObject($item)
            }
            # Newest first, so everything after this one is older too.
            if ($old) { break }
            $item = $items.GetNext()
        }
    }
    catch {
        $stats.Failed++
        Write-Host "  COULD NOT READ THIS FOLDER: $($_.Exception.Message)" -ForegroundColor Yellow
    }
}

try {
    Write-Host 'PULL EMAILS FROM OUTLOOK'
    Write-Host 'Saves copies to this PC. Nothing in your mailbox is changed.'
    Write-Host 'Reads every mail folder in your mailbox, including Sent, Deleted and Junk.'
    Write-Host ''

    $days = 0
    while ($days -lt 1) {
        $answer = ([string](Read-Host 'How many days back? (press Enter for 7)')).Trim()
        if (-not $answer) { $days = 7 }
        elseif (-not [int]::TryParse($answer, [ref]$days) -or $days -lt 1 -or $days -gt 7300) {
            $days = 0
            Write-Host 'Please type a whole number, such as 30.'
        }
    }
    $word = ([string](Read-Host 'Only emails with this word in the sender or subject (press Enter for all)')).Trim()
    $since = (Get-Date).Date.AddDays(-$days)

    Write-Host ''
    Write-Host 'Connecting to Outlook...'
    try {
        $outlook = New-Object -ComObject Outlook.Application
        $namespace = $outlook.GetNamespace('MAPI')
        $inbox = $namespace.GetDefaultFolder(6)
        $mailbox = $inbox.Store.GetRootFolder()
    }
    catch {
        Write-Host 'Could not connect to classic Outlook.' -ForegroundColor Red
        Write-Host 'Open Outlook (classic), wait for your inbox to load, then run this again.'
        Write-Host 'Do not use "Run as administrator".'
        Write-Host "Details: $($_.Exception.Message)"
        return
    }
    Write-Host "Mailbox: $($inbox.Store.DisplayName)"

    $root = Join-Path ([Environment]::GetFolderPath('MyDocuments')) 'Pulled Emails'
    $runDir = Join-Path $root (Get-Date -Format 'yyyy-MM-dd HHmmss')
    $emailDir = Join-Path $runDir 'Emails'
    $csvPath = Join-Path $runDir 'Email list.csv'
    $donePath = Join-Path $root 'already-saved.txt'
    [void][IO.Directory]::CreateDirectory($root)

    $done = @{}
    if (Test-Path -LiteralPath $donePath) {
        foreach ($line in [IO.File]::ReadAllLines($donePath)) { if ($line) { $done[$line] = $true } }
    }
    $stats = @{ Saved = 0; Skipped = 0; Attachments = 0; Problems = 0; Failed = 0; Folders = 0 }

    # Drafts (16), Outbox (4) and Sync Issues (20) hold no sent or received emails, so they are left out.
    $skipFolders = @{}
    foreach ($number in 16, 4, 20) {
        try { $skipFolders[[string]$namespace.GetDefaultFolder($number).EntryID] = $true } catch { }
    }

    Read-Subfolders $mailbox ''

    Write-Host ''
    Write-Host "Checked $($stats.Folders) folders."
    Write-Host "Saved $($stats.Saved) emails and $($stats.Attachments) attachments."
    Write-Host "Skipped $($stats.Skipped) that were already saved."
    if ($stats.Failed) { Write-Host "$($stats.Failed) could not be saved or read. See the messages above." -ForegroundColor Yellow }
    if ($stats.Problems) { Write-Host "$($stats.Problems) attachments were not saved. See the Problems column in the list." -ForegroundColor Yellow }
    if ($stats.Saved) {
        Write-Host "Folder: $runDir"
        Invoke-Item -LiteralPath $runDir
    }
}
catch {
    Write-Host "Something went wrong: $($_.Exception.Message)" -ForegroundColor Red
}
