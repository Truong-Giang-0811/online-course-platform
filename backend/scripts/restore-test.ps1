# Kiểm tra bản sao lưu: phục hồi vào database TẠM (<db>_restoretest), so số bản ghi với dữ liệu thật, rồi xóa database tạm.
# Không bao giờ ghi vào database thật.
# Chạy: powershell -ExecutionPolicy Bypass -File backend\scripts\restore-test.ps1 [-Archive <file .archive.gz>]
param(
  [string]$BackupDir = "$env:USERPROFILE\Backups\online-course-platform",
  [string]$Archive = "",          # mặc định: bản sao lưu mới nhất
  [double]$MaxDataSizeMB = 200    # Atlas M0 chỉ có 512 MB; bản phục hồi chiếm thêm chừng ấy dung lượng
)
$ErrorActionPreference = "Stop"
. "$PSScriptRoot\mongo-tools.ps1"

$uri = Get-EnvValue "MONGODB_CONNECTIONSTRING"   # cần quyền ghi để tạo database tạm
if (-not $uri) { throw "Thiếu MONGODB_CONNECTIONSTRING trong backend\.env." }
$db = Get-DbName $uri
$testDb = "${db}_restoretest"

if (-not $Archive) {
  $latest = Get-ChildItem $BackupDir -Filter "$db-*.archive.gz" -ErrorAction SilentlyContinue | Sort-Object Name -Descending | Select-Object -First 1
  if (-not $latest) { throw "Không có bản sao lưu nào trong $BackupDir. Chạy backup-db.ps1 trước." }
  $Archive = $latest.FullName
}

Push-Location $BackendDir
try {
  $size = node scripts/restore-check.mjs size $db | ConvertFrom-Json
  if ($LASTEXITCODE -ne 0) { throw "Không đo được dung lượng database." }
  Write-Host "Database '$db': $($size.dataSizeMB) MB dữ liệu, $($size.collections) collection."
  if ($size.dataSizeMB -gt $MaxDataSizeMB) { throw "Dữ liệu lớn hơn $MaxDataSizeMB MB, dừng để tránh vượt dung lượng Atlas." }

  Write-Host "Phục hồi '$Archive' vào database tạm '$testDb'..."
  # --drop chỉ tác động lên namespace đích ($testDb.*), không đụng tới database thật.
  Invoke-MongoTool "mongorestore" $uri @("--gzip", "--archive=$Archive", "--nsInclude=$db.*", "--nsFrom=$db.*", "--nsTo=$testDb.*", "--drop")

  node scripts/restore-check.mjs compare $db $testDb
  if ($LASTEXITCODE -ne 0) { throw "Bản phục hồi không đầy đủ." }
  Write-Host "KẾT QUẢ: bản sao lưu phục hồi được." -ForegroundColor Green
} finally {
  Pop-Location
}
