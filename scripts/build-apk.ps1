#requires -Version 5.1
<#
  Gradle-free APK build for "Paraspara Dīkṣā".

  Pipeline
    aapt2 compile   res -> res.zip
    aapt2 link      manifest + resources -> base.apk + R.java
    javac           Java sources + R.java  (JDK 21, --release 11)
    d8              classes -> classes.dex
    clang++ (NDK)   cpp/native-lib.cpp -> libparaspara_core.so for 3 ABIs
    zip update      add classes.dex + lib/*/*.so to base.apk
    zipalign        page-align .so files
    apksigner       debug keystore, v1+v2 signatures
    verify          apksigner verify + aapt2 dump badging

  Output: android\dist\Paraspara-Diksha-debug.apk (+ copy in the project root)
#>
$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.IO.Compression.FileSystem
Add-Type -AssemblyName System.IO.Compression

$root    = Split-Path -Parent $PSScriptRoot
$app     = Join-Path $root "android\app"
$build   = Join-Path $root "android\build"
$dist    = Join-Path $root "android\dist"
$sdk     = $env:ANDROID_HOME
$bt      = Join-Path $sdk "build-tools\36.0.0"
$androidJar = Join-Path $sdk "platforms\android-34\android.jar"
$ndk     = Join-Path $sdk "ndk\28.2.13676358"
$clang   = Join-Path $ndk "toolchains\llvm\prebuilt\windows-x86_64\bin\clang++.exe"
$jdk     = Join-Path $env:USERPROFILE "tools\jdk21"
$javac   = Join-Path $jdk "bin\javac.exe"
$keytool = Join-Path $jdk "bin\keytool.exe"
$env:JAVA_HOME = $jdk

function Fail($msg) {
  Write-Host ""
  Write-Host "BUILD FAILED: $msg" -ForegroundColor Red
  exit 1
}

function Step($msg) {
  Write-Host ""
  Write-Host "==> $msg" -ForegroundColor Cyan
}

function Run($exe, [string[]]$arguments) {
  & $exe @arguments
  if ($LASTEXITCODE -ne 0) {
    Fail "$([System.IO.Path]::GetFileName($exe)) exited with $LASTEXITCODE"
  }
}

foreach ($tool in @($bt, $androidJar, $ndk, $clang, $javac, $keytool)) {
  if (-not (Test-Path $tool)) { Fail "missing toolchain path: $tool" }
}

if (Test-Path $build) { Remove-Item $build -Recurse -Force }
New-Item -ItemType Directory -Force -Path $build, $dist | Out-Null

# ------------------------------------------------------------------ resources
Step "aapt2 compile"
$resZip = Join-Path $build "res.zip"
Run (Join-Path $bt "aapt2.exe") @("compile", "--dir", (Join-Path $app "res"), "-o", $resZip)

Step "aapt2 link"
$baseApk = Join-Path $build "base-unsigned.apk"
$gen = Join-Path $build "gen"
New-Item -ItemType Directory -Force -Path $gen | Out-Null
Run (Join-Path $bt "aapt2.exe") @(
  "link",
  "-o", $baseApk,
  "-I", $androidJar,
  "--manifest", (Join-Path $app "AndroidManifest.xml"),
  "-R", $resZip,
  "--java", $gen,
  "--min-sdk-version", "24",
  "--target-sdk-version", "34",
  "--version-code", "4",
  "--version-name", "1.1.2",
  "--auto-add-overlay"
)
if (-not (Test-Path $baseApk)) { Fail "aapt2 link produced no APK" }

# ------------------------------------------------------------------ java
Step "javac"
$classes = Join-Path $build "classes"
New-Item -ItemType Directory -Force -Path $classes | Out-Null
$sources = @()
$sources += (Get-ChildItem (Join-Path $app "src") -Recurse -Filter *.java | ForEach-Object { $_.FullName })
$sources += (Get-ChildItem $gen -Recurse -Filter *.java | ForEach-Object { $_.FullName })
if ($sources.Count -eq 0) { Fail "no Java sources found" }
$javacArgs = @("-encoding", "UTF-8", "-source", "11", "-target", "11",
  "-Xlint:-options", "-classpath", $androidJar, "-d", $classes) + $sources
Run $javac $javacArgs

# ------------------------------------------------------------------ dex
Step "d8"
$dexDir = Join-Path $build "dex"
New-Item -ItemType Directory -Force -Path $dexDir | Out-Null
$classFiles = Get-ChildItem $classes -Recurse -Filter *.class | ForEach-Object { $_.FullName }
Run (Join-Path $bt "d8.bat") (@("--release", "--min-api", "24", "--lib", $androidJar,
  "--output", $dexDir) + $classFiles)
$dex = Join-Path $dexDir "classes.dex"
if (-not (Test-Path $dex)) { Fail "d8 produced no classes.dex" }

# ------------------------------------------------------------------ native
Step "NDK C++ core"
$abis = [ordered]@{
  "arm64-v8a"   = "aarch64-linux-android24"
  "armeabi-v7a" = "armv7a-linux-androideabi24"
  "x86_64"      = "x86_64-linux-android24"
}
$nativeLibs = @()
foreach ($abi in $abis.Keys) {
  $outDir = Join-Path $build "lib\$abi"
  New-Item -ItemType Directory -Force -Path $outDir | Out-Null
  $so = Join-Path $outDir "libparaspara_core.so"
  Run $clang @("--target=$($abis[$abi])", "-fPIC", "-shared", "-O2",
    "-fno-exceptions", "-fno-rtti", "-Wall",
    "-o", $so, (Join-Path $app "cpp\native-lib.cpp"), "-llog")
  $nativeLibs += [pscustomobject]@{ Abi = $abi; Path = $so }
}

# ------------------------------------------------------------------ package
Step "package classes.dex + native libs"
$zip = [System.IO.Compression.ZipFile]::Open($baseApk, [System.IO.Compression.ZipArchiveMode]::Update)
try {
  $dexEntry = $zip.CreateEntry("classes.dex", [System.IO.Compression.CompressionLevel]::Optimal)
  $dexIn = [System.IO.File]::OpenRead($dex)
  $dexOut = $dexEntry.Open()
  $dexIn.CopyTo($dexOut)
  $dexOut.Dispose()
  $dexIn.Dispose()

  foreach ($lib in $nativeLibs) {
    $entryName = "lib/" + $lib.Abi + "/libparaspara_core.so"
    $entry = $zip.CreateEntry($entryName, [System.IO.Compression.CompressionLevel]::Optimal)
    $in = [System.IO.File]::OpenRead($lib.Path)
    $out = $entry.Open()
    $in.CopyTo($out)
    $out.Dispose()
    $in.Dispose()
  }
} finally {
  $zip.Dispose()
}

# ------------------------------------------------------------------ align
Step "zipalign"
$aligned = Join-Path $build "base-aligned.apk"
Run (Join-Path $bt "zipalign.exe") @("-p", "-f", "4", $baseApk, $aligned)

# ------------------------------------------------------------------ sign
Step "sign (debug keystore)"
$ks = Join-Path $root "android\debug.keystore"
if (-not (Test-Path $ks)) {
  Run $keytool @("-genkeypair", "-keystore", $ks, "-storepass", "android",
    "-keypass", "android", "-alias", "androiddebugkey", "-keyalg", "RSA",
    "-keysize", "2048", "-validity", "10000",
    "-dname", "CN=Android Debug,O=Paraspara,C=IN")
}
$final = Join-Path $dist "Paraspara-Diksha-debug.apk"
if (Test-Path $final) { Remove-Item $final -Force }
Run (Join-Path $bt "apksigner.bat") @("sign", "--ks", $ks, "--ks-pass", "pass:android",
  "--key-pass", "pass:android", "--ks-key-alias", "androiddebugkey",
  "--v1-signing-enabled", "true", "--v2-signing-enabled", "true",
  "--out", $final, $aligned)

# ------------------------------------------------------------------ verify
Step "verify"
Run (Join-Path $bt "apksigner.bat") @("verify", "--verbose", "--print-certs", $final)
Write-Host ""
& (Join-Path $bt "aapt2.exe") dump badging $final | Select-String -Pattern "^package:|^application-label|^launchable-activity|^sdkVersion|^targetSdkVersion|^native-code"

# ------------------------------------------------------------------ publish
Copy-Item $final (Join-Path $root "Paraspara-Diksha-debug.apk") -Force

# Keep the APK downloadable from the web app itself (/download).
$publicDir = Join-Path $root "public"
New-Item -ItemType Directory -Force -Path $publicDir | Out-Null
Copy-Item $final (Join-Path $publicDir "Paraspara-Diksha.apk") -Force

$size = [Math]::Round((Get-Item $final).Length / 1KB, 1)
$sha = (Get-FileHash $final -Algorithm SHA256).Hash.Substring(0, 16)

Write-Host ""
Write-Host "APK READY" -ForegroundColor Green
Write-Host "  $final"
Write-Host "  $size KB   sha256:$sha..."
