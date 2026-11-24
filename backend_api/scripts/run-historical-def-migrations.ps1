[CmdletBinding(DefaultParameterSetName='Preflight')]
param(
    [Parameter(ParameterSetName='Aplicar')][switch]$Aplicar,
    [Parameter(ParameterSetName='VerificarCierre')][switch]$VerificarCierre
)

$ErrorActionPreference = 'Stop'
$runner = Join-Path $PSScriptRoot 'close-historical-defs.cjs'
$node = (Get-Command node -CommandType Application | Select-Object -First 1).Source
$windowsRoot = [Environment]::GetFolderPath([Environment+SpecialFolder]::Windows)

function New-DefRunnerStartInfo {
    param([string]$Mode)
    $start = New-Object System.Diagnostics.ProcessStartInfo
    $start.FileName = $node
    $start.Arguments = '"' + $runner + '" ' + $Mode
    $start.UseShellExecute = $false
    $start.EnvironmentVariables['SystemRoot'] = $windowsRoot
    return $start
}

$mode = if ($VerificarCierre) { '--verify' } else { '--check' }
$check = [System.Diagnostics.Process]::Start((New-DefRunnerStartInfo $mode))
try {
    $check.WaitForExit()
    $checkCode = $check.ExitCode
}
finally {
    $check.Dispose()
}
if ($checkCode -ne 0) { exit $checkCode }
if (-not $Aplicar) { exit 0 }

Write-Host 'Destino autorizado: 127.0.0.1:5432/bolsa_trabajo.'
Write-Host 'Prisma aplicara DEF-03 y DEF-01 y validara la clave foranea de ActivityLog.'
$password = Read-Host 'Contrasena vigente de postgres (entrada oculta)' -AsSecureString
if ($password.Length -lt 1 -or $password.Length -gt 1024) {
    $password.Dispose()
    throw 'La entrada segura debe contener entre 1 y 1024 caracteres.'
}

$pointer = [IntPtr]::Zero
$buffer = New-Object byte[] ($password.Length * 2)
$process = $null
try {
    $start = New-DefRunnerStartInfo '--apply'
    $start.RedirectStandardInput = $true
    $process = [System.Diagnostics.Process]::Start($start)
    try {
        $pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($password)
        [Runtime.InteropServices.Marshal]::Copy($pointer, $buffer, 0, $buffer.Length)
        $stream = $process.StandardInput.BaseStream
        $stream.Write($buffer, 0, $buffer.Length)
        $stream.Flush()
    }
    finally {
        [Array]::Clear($buffer, 0, $buffer.Length)
        if ($pointer -ne [IntPtr]::Zero) {
            [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)
            $pointer = [IntPtr]::Zero
        }
        $password.Dispose()
        $process.StandardInput.Close()
    }
    $process.WaitForExit()
    exit $process.ExitCode
}
finally {
    [Array]::Clear($buffer, 0, $buffer.Length)
    if ($pointer -ne [IntPtr]::Zero) { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer) }
    $password.Dispose()
    if ($null -ne $process) { $process.Dispose() }
}
