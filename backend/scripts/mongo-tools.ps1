# Hàm dùng chung cho backup-db.ps1 và restore-test.ps1 (được dot-source, không chạy trực tiếp).

$BackendDir = Split-Path $PSScriptRoot -Parent

# Đọc một biến từ backend\.env mà không in giá trị ra màn hình.
function Get-EnvValue([string]$Name) {
  $line = Get-Content (Join-Path $BackendDir ".env") | Where-Object { $_ -match "^\s*$Name\s*=" } | Select-Object -First 1
  if (-not $line) { return $null }
  return ($line -split "=", 2)[1].Trim().Trim('"').Trim("'")
}

function Get-DbName([string]$Uri) {
  $name = (($Uri -replace "^mongodb(\+srv)?://[^/]+", "") -replace "\?.*$", "").Trim("/")
  if (-not $name) { throw "Chuỗi kết nối không có tên database." }
  return $name
}

function Get-MongoTool([string]$Name) {
  $cmd = Get-Command $Name -ErrorAction SilentlyContinue
  if ($cmd) { return $cmd.Source }
  $exe = Get-ChildItem "C:\Program Files\MongoDB\Tools" -Recurse -Filter "$Name.exe" -ErrorAction SilentlyContinue | Select-Object -First 1
  if (-not $exe) { throw "Không tìm thấy $Name. Cài bằng: winget install MongoDB.DatabaseTools" }
  return $exe.FullName
}

# Truyền chuỗi kết nối qua file --config tạm để mật khẩu không lộ trong danh sách tiến trình.
function Invoke-MongoTool([string]$Name, [string]$Uri, [string[]]$Arguments) {
  $config = Join-Path $env:TEMP ("mongo-" + [guid]::NewGuid().ToString("N") + ".yaml")
  try {
    Set-Content -Path $config -Value ("uri: '" + $Uri.Replace("'", "''") + "'") -Encoding ascii
    & (Get-MongoTool $Name) "--config=$config" @Arguments
    if ($LASTEXITCODE -ne 0) { throw "$Name thất bại (mã $LASTEXITCODE)." }
  } finally {
    Remove-Item $config -Force -ErrorAction SilentlyContinue
  }
}
