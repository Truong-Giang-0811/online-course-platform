# Sao lưu database MongoDB Atlas bằng mongodump (chỉ đọc, không thay đổi dữ liệu).
# Chạy: powershell -ExecutionPolicy Bypass -File backend\scripts\backup-db.ps1
# Ưu tiên MONGODB_BACKUP_URI (user chỉ có quyền read) trong backend\.env, nếu không có thì dùng MONGODB_CONNECTIONSTRING.
param(
  [string]$BackupDir = "$env:USERPROFILE\Backups\online-course-platform",
  [string]$CloudDir = "",   # ví dụ thư mục OneDrive/Google Drive để có bản sao thứ hai
  [int]$Keep = 7            # số bản gần nhất được giữ lại ở mỗi nơi
)
$ErrorActionPreference = "Stop"
. "$PSScriptRoot\mongo-tools.ps1"

New-Item -ItemType Directory -Force -Path $BackupDir | Out-Null
$log = Join-Path $BackupDir "backup.log"
function Write-Log([string]$Message) {
  $line = "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') $Message"
  Write-Host $line
  Add-Content -Path $log -Value $line -Encoding utf8
}

try {
  $uri = Get-EnvValue "MONGODB_BACKUP_URI"
  $source = "MONGODB_BACKUP_URI"
  if (-not $uri) { $uri = Get-EnvValue "MONGODB_CONNECTIONSTRING"; $source = "MONGODB_CONNECTIONSTRING" }
  if (-not $uri) { throw "Thiếu chuỗi kết nối trong backend\.env." }
  $db = Get-DbName $uri

  $file = Join-Path $BackupDir ("$db-" + (Get-Date -Format "yyyyMMdd-HHmmss") + ".archive.gz")
  Write-Log "Bắt đầu sao lưu database '$db' (dùng $source)."
  Invoke-MongoTool "mongodump" $uri @("--db=$db", "--gzip", "--archive=$file")
  $sizeKb = [math]::Round((Get-Item $file).Length / 1KB, 1)
  Write-Log "Sao lưu xong: $file ($sizeKb KB)."

  if ($CloudDir) {
    New-Item -ItemType Directory -Force -Path $CloudDir | Out-Null
    Copy-Item $file $CloudDir -Force
    Write-Log "Đã chép bản sao sang $CloudDir."
  }

  # Xoay vòng: chỉ giữ $Keep bản mới nhất ở mỗi thư mục.
  foreach ($dir in @($BackupDir, $CloudDir) | Where-Object { $_ }) {
    Get-ChildItem $dir -Filter "$db-*.archive.gz" | Sort-Object Name -Descending | Select-Object -Skip $Keep |
      ForEach-Object { Remove-Item $_.FullName -Force; Write-Log "Xóa bản cũ: $($_.Name)" }
  }
} catch {
  Write-Log "LỖI: $($_.Exception.Message)"
  exit 1
}
