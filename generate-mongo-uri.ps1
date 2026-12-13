$ErrorActionPreference = 'Stop'

function Test-UnfilledPlaceholder([string] $Value) {
    return $Value -match '^\s*<(?:db_username|db_password|username|password)>\s*$' -or
        $Value -match '^(?:db[_ -]?(?:username|password)|your[_ -]?(?:username|password)|(?:username|password)[_ -]?here|replace[_ -]?me)$'
}

$securePassword = $null
$credential = $null
$passwordPlain = $null
$uri = $null

try {
    $user = (Read-Host 'MongoDB Username').Trim()
    if ([string]::IsNullOrWhiteSpace($user)) {
        throw 'MongoDB username cannot be empty.'
    }
    if (Test-UnfilledPlaceholder $user) {
        throw 'Replace the MongoDB username placeholder with your Atlas database username.'
    }

    $securePassword = Read-Host 'MongoDB Password' -AsSecureString
    $credential = [System.Management.Automation.PSCredential]::new($user, $securePassword)
    $passwordPlain = $credential.GetNetworkCredential().Password

    if ([string]::IsNullOrWhiteSpace($passwordPlain)) {
        throw 'MongoDB password cannot be empty.'
    }
    if (Test-UnfilledPlaceholder $passwordPlain) {
        throw 'Replace the MongoDB password placeholder with your Atlas database password.'
    }

    $encodedUser = [uri]::EscapeDataString($user)
    $encodedPassword = [uri]::EscapeDataString($passwordPlain)
    $uri = 'mongodb+srv://' + $encodedUser + ':' + $encodedPassword + '@cluster0.pg4llo8.mongodb.net/b2bportal?authSource=admin'
    if ($uri.Contains("`r") -or $uri.Contains("`n")) {
        throw 'Generated MongoDB URI unexpectedly contains a line break.'
    }

    Set-Clipboard -Value $uri -ErrorAction Stop
    Write-Host 'Connection string copied successfully!'
}
catch {
    # Do not print exception details: clipboard and credential errors can include sensitive context.
    Write-Host 'Could not generate or copy the MongoDB connection string. Check the input and clipboard access, then try again.'
}
finally {
    if ($securePassword) { $securePassword.Dispose() }
    $credential = $null
    $passwordPlain = $null
    $encodedUser = $null
    $encodedPassword = $null
    $uri = $null
}
