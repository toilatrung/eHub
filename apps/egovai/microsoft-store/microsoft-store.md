# Phát hành eGovAI qua Microsoft Store

Gói Windows x64 dùng chung bước ghép Electron, mã ứng dụng và `resources\bin\agy.exe` với bộ cài eGovAI. Microsoft ký MSIX sau khi duyệt. Người phát hành cá nhân có thể dùng luồng này mà không mua chứng thư ký số. Kết quả chạy với Smart App Control (SAC) phải được đo trên gói lấy từ Store. [Microsoft Learn về ký MSIX](https://learn.microsoft.com/windows/apps/package-and-deploy/code-signing-options)

## 1. Đăng ký và giữ tên

1. Bắt đầu tại [cổng đăng ký Microsoft Store](https://storedeveloper.microsoft.com/). Chọn **Get started for free → Individual developer**, đăng nhập bằng tài khoản Microsoft cá nhân, chọn thị trường, xác minh danh tính bằng giấy tờ và ảnh theo hướng dẫn. Hoàn tất hồ sơ rồi vào Partner Center bằng cùng tài khoản. **Cần xác nhận** luồng đăng ký miễn phí và giấy tờ được chấp nhận cho chính tài khoản Việt Nam của người phát hành. [Hướng dẫn đăng ký cá nhân](https://learn.microsoft.com/windows/apps/publish/whats-new-individual-developer)
2. Trong **Apps and games**, tạo sản phẩm Windows dạng **MSIX**. Kiểm tra tên **eGovAI** còn trống và giữ tên. **Cần xác nhận** tên giữ được. Manifest và Store listing trong hướng dẫn này dùng tên eGovAI.
3. Mở sản phẩm, vào **Product management → Product identity**. Chép chính xác ba trường `Package/Identity/Name`, `Package/Identity/Publisher` (gồm cả `CN=`) và `Package/Properties/PublisherDisplayName`. Lưu riêng Store ID và liên kết private để cài thử. [Quản lý định danh sản phẩm](https://learn.microsoft.com/windows/apps/publish/product-management-and-services)

## 2. Tạo gói

Chạy tại gốc repo trên Windows x64, đã cài dependencies của workspace, pnpm, Electron x64 và agy. Script tìm MakeAppx từ Windows SDK, gói NuGet Microsoft.Windows.SDK.BuildTools hoặc PATH. Khi gọi qua pnpm, dùng đường dẫn tuyệt đối cho `-SdkBin` (thư mục công cụ x64) và `-AgyPath` (tệp agy để đóng gói).

```powershell
# Bản thử dùng identity riêng eGovAI.LocalTest.
pnpm package:msix

# Bản nộp. Thay các chuỗi trong dấu <> bằng đúng giá trị của sản phẩm.
pnpm package:msix -IdentityName '<Package/Identity/Name>' -Publisher '<CN=...>' -PublisherDisplayName '<tên nhà phát hành>' -PackageVersion 1.0.0.0
```

Kết quả ở `apps\egovai\dist\eGovAI-<version>.msix`. Tên tệp theo phiên bản ứng dụng. Mặc định manifest dùng phiên bản trong `apps/egovai/package.json` thêm `.0`, ví dụ `0.3.0.0` khi thử. Store yêu cầu phần đầu lớn hơn 0, phần cuối bằng 0 và từng phần tối đa 65535. **Cần xác nhận** số phiên bản Store đầu tiên của sản phẩm, ví dụ `1.0.0.0`, rồi tăng số phiên bản cho bản cập nhật kế tiếp. [Quy tắc phiên bản gói](https://learn.microsoft.com/windows/apps/publish/publish-your-app/package-version-numbering)

Pha `MsixStage` dùng thư mục riêng `apps\egovai\build\msix\stage\eGovAI`. MakeAppx kiểm tra manifest khi đóng gói. Ba logo PNG kích thước 44, 50 và 150 px lấy từ `installer/egovai-256.png`. Có thể dùng `-UseStage` khi chỉ đổi identity, phiên bản manifest hoặc chữ ký và đã có stage hoàn chỉnh từ cùng mã nguồn. Gỡ đăng ký gói loose trước khi ghép lại stage. Mỗi lần đóng gói thành công sẽ thay tệp kết quả cùng tên.

### Ký thử cục bộ (tùy chọn)

Trong Windows PowerShell của người thử, tạo chứng thư cho identity thử, lưu khóa riêng ở `CurrentUser\My`. Ví dụ dưới đây tạo riêng tệp `-local-signed.msix` và xuất phần chứng thư công khai.

```powershell
$cert = New-SelfSignedCertificate -Type Custom -Subject 'CN=eGovAI Local Test' -KeyUsage DigitalSignature -HashAlgorithm SHA256 -CertStoreLocation Cert:\CurrentUser\My -TextExtension @('2.5.29.37={text}1.3.6.1.5.5.7.3.3','2.5.29.19={text}CA=false')
pnpm package:msix -UseStage -TestCertificateThumbprint $cert.Thumbprint
Export-Certificate -Cert $cert -FilePath apps\egovai\build\msix\local-test.cer
```

Nếu thử cài tệp MSIX này, quản trị viên máy thử nhập riêng `.cer` vào `Cert:\LocalMachine\TrustedPeople`, rồi chạy `Add-AppxPackage -Path <đường-dẫn-gói-local-signed.msix>`. Sau khi gỡ gói, xóa đúng thumbprint vừa thêm khỏi TrustedPeople và My. Cách đăng ký thư mục bên dưới dùng Developer Mode và bỏ qua bước tạo chứng thư. [Hướng dẫn ký thử](https://learn.microsoft.com/windows/msix/package/sign-msix-package-guide)

## 3. Đăng ký và thử tại máy phát triển

Bật **Developer Mode** trong Windows Settings, giữ SAC ở **On**. Dùng Windows PowerShell trong tài khoản thử. Kiểm tra trước rằng tài khoản chưa có `eGovAI.LocalTest`.

```powershell
$layout = Resolve-Path 'apps\egovai\build\msix\stage\eGovAI'
Add-AppxPackage -Register (Join-Path $layout 'AppxManifest.xml')
$pkg = Get-AppxPackage -Name eGovAI.LocalTest
$pkg | Select-Object Name, Version, InstallLocation, SignatureKind, IsDevelopmentMode
explorer.exe "shell:AppsFolder\$($pkg.PackageFamilyName)!App"
```

Thực hiện các phép thử trong một thư mục dự án trống do người thử chọn. Dùng nội dung giả lập.

| Chức năng | Bằng chứng cần ghi |
| --- | --- |
| Khởi động | Có cửa sổ eGovAI tương tác được sau khi mở bằng định danh gói. |
| Chat | Gửi một câu hỏi đơn giản, nhận câu trả lời thật. Ghi đường dẫn và phiên bản agy trong Cài đặt. |
| Shell | Chọn chế độ `accept-edits` hoặc xác nhận quyền trên giao diện. Yêu cầu chạy `Get-Date -Format yyyy-MM-dd` và kiểm tra kết quả công cụ thực thi. |
| Word | Soạn một đoạn tiếng Việt, xuất DOCX vào thư mục dự án, mở lại và so khớp nội dung. |
| Excel | Điền hai ô, lưu XLSX và mở lại để so khớp giá trị. |
| Trình duyệt nhúng | Mở một trang HTTPS trong tab trình duyệt của eGovAI, kiểm tra URL và nội dung hiển thị. |

Đóng cửa sổ thử. Gỡ đúng gói đã đăng ký bằng `Remove-AppxPackage -Package $pkg.PackageFullName`, kiểm tra `Get-AppxPackage -Name eGovAI.LocalTest` không còn kết quả. Nếu SAC chặn khởi động, ghi mã lỗi và sự kiện trong **Microsoft-Windows-CodeIntegrity/Operational**. Lặp lại các mục phụ thuộc cửa sổ ở bước 4.

Kết quả bản loose `0.3.0.0` trên máy thử ngày 28/11/2026, với Developer Mode và SAC bật

- Windows đăng ký gói với `SignatureKind=None` và `IsDevelopmentMode=True`. Cửa sổ eGovAI mở qua định danh gói.
- agy trả lời và soạn thông báo thử trong chat. eGovAI xuất DOCX và nội dung đọc lại khớp bản thảo.
- Tab trình duyệt nhúng tải được `https://example.org/`. eGovAI tạo và mở lại XLSX, kiểm tra tệp cho thấy A1 chứa `MSIX 731` và B1 chứa số `42`.
- agy kèm gói nhận yêu cầu `Get-Date` với `--mode accept-edits`. CLI báo từ chối quyền chạy lệnh ngoài sandbox. **Cần xác nhận** bằng một phiên có người dùng duyệt quyền và kiểm tra stdout thật.

### Đường dẫn khi chạy

| Thành phần | Nơi đọc/ghi |
| --- | --- |
| Cấu hình, hội thoại, nhật ký kiểm toán | Electron `userData` của ấn bản, đường dẫn logic `%APPDATA%\egovai-desktop`. Windows có thể chuyển hướng AppData theo identity gói. |
| Tab web, cookie, cache | Partition Electron `persist:egovai-browser` trong dữ liệu phiên. Playwright fallback mở Chrome/Edge đã cài với hồ sơ tạm. |
| Word, Excel, cấu hình dự án | Thư mục làm việc hoặc tệp đích do người dùng chọn. |
| agy | Phiên Google ở `~\.gemini\antigravity-cli`. Khi tự dò, ưu tiên bản cài riêng `%LOCALAPPDATA%\agy\bin\agy.exe` nếu `--version` mới hơn bản kèm. Phiên bản bằng nhau hoặc kết quả so sánh không xác định sẽ dùng bản kèm. Đường dẫn tùy chỉnh hợp lệ trong Cài đặt luôn được ưu tiên. |
| Cập nhật | Store cập nhật gói. Trong tiến trình MSIX, eGovAI tắt trình cập nhật EXE từ GitHub và đặt `AGY_CLI_DISABLE_AUTO_UPDATE=true` cho tiến trình con. Người dùng có thể cập nhật bản agy cài riêng bằng CLI bên ngoài eGovAI. [Google Antigravity CLI](https://antigravity.google/docs/cli/troubleshooting) |

## 4. Nộp riêng và kiểm tra chữ ký Store

1. Sau khi xác nhận quyền đối với Antigravity theo mục 5, tạo submission cho tên đã giữ và tải lên **MSIX chưa ký có identity thật**. Điền mô tả, ảnh chụp, phân loại độ tuổi, thông tin hỗ trợ/quyền riêng tư và các trường bắt buộc. Dùng giải trình `runFullTrust` ở mục 5. Cung cấp cách thử đăng nhập và một dự án mẫu với dữ liệu giả lập. **Cần xác nhận** quy trình tài khoản thử và kết quả xét duyệt capability của Microsoft.
2. Trong **Pricing and availability → Visibility**, chọn **Private audience**, thêm tài khoản Microsoft cá nhân của người thử vào **known user group**. Để trống lịch tự chuyển sang công khai. Tùy chọn **not discoverable / direct link only** vẫn cho người có link truy cập theo điều kiện của listing. Một sản phẩm đã nộp dạng Public sẽ không thể quay lại Private audience. [Tùy chọn phân phối riêng và ẩn](https://learn.microsoft.com/windows/apps/publish/publish-your-app/msix/visibility-options)
3. Sau khi được duyệt và phát hành cho nhóm riêng, đăng nhập Store bằng tài khoản trong nhóm trên máy Windows 11 x64 có SAC **On**. Cài từ link **private audience**. Chạy `Get-AppxPackage -Name '<Package/Identity/Name>' | Select Name,Version,SignatureKind,IsDevelopmentMode,InstallLocation`. Ghi nhận `SignatureKind = Store`, `IsDevelopmentMode = False`, phiên bản và trạng thái SAC. Ưu tiên thử trên máy sạch với agy kèm gói, sau đó thử thêm máy có agy cài riêng mới hơn.
4. **Cần xác nhận** toàn bộ sáu chức năng ở bảng trên với bản do Store ký, gồm quyền đọc/ghi thực tế bên ngoài gói. Gọi thêm thao tác desktop dùng helper native để kiểm tra các PE phụ thuộc. Nếu lỗi, lưu tên PE, phiên bản, thời điểm và sự kiện Code Integrity. Chỉ sau khi nghiệm thu, tạo submission kế tiếp, chọn **Public audience**, cấu hình khả năng tìm kiếm, thị trường và thời điểm phát hành.

## 5. Quyền đối với Antigravity và giải trình cho Microsoft

### Quyền đối với Antigravity

Đối chiếu ngày 29/11/2026. Điều khoản chung của Google hạn chế sao chép và phân phối phần mềm của Google. Điều 6 của điều khoản bổ sung Antigravity quy định riêng việc dùng phần mềm bên thứ ba để truy cập dịch vụ. eGovAI gọi CLI chính thức từ một giao diện bên thứ ba. Cần Google xác nhận bằng văn bản cả quyền phân phối lại bản Windows x64 của `agy.exe` qua Microsoft Store và quyền sử dụng CLI để truy cập dịch vụ theo luồng tích hợp của eGovAI. Việc để người dùng tự cài CLI chỉ giải quyết phần phân phối tệp. Microsoft Store cũng yêu cầu việc sử dụng dịch vụ bên thứ ba phải được điều khoản của dịch vụ đó cho phép. [Điều khoản chung của Google](https://policies.google.com/terms) · [Điều khoản bổ sung Antigravity](https://antigravity.google/terms) · [Chính sách Microsoft Store](https://learn.microsoft.com/windows/apps/publish/store-policies)

Nội dung hỏi Google

> I develop eGovAI, an independent Windows desktop app for Vietnamese public-sector office workflows. eGovAI invokes the official Google Antigravity CLI (`agy.exe`) as a subprocess and uses the CLI's own Google sign-in. Does Google authorize this integration under section 6 of the Google Antigravity Additional Terms of Service, including if users install the CLI separately? Separately, may I redistribute the unmodified, Google-signed Windows x64 CLI inside eGovAI's MSIX through the Microsoft Store for private testing and public distribution? If either use is permitted, please identify the applicable license or provide written authorization and any conditions.

### Giải trình `runFullTrust`

Dán vào **Submission options → Restricted capabilities** sau khi xác nhận quyền đối với bản phát hành thực tế. Microsoft dùng trường này để xét lý do cần capability. [Hướng dẫn Submission options cho MSIX](https://learn.microsoft.com/windows/apps/publish/publish-your-app/msix/manage-submission-options)

> eGovAI is an Electron-based Win32 desktop application for Vietnamese public-sector office workflows. The MSIX declares `runFullTrust` because its entry point is `Windows.FullTrustApplication`. It runs at medium integrity under the signed-in Windows user's account and does not request administrator elevation. The desktop process reads and writes Word and Excel files in project or output locations selected by the user. It launches the Google Antigravity CLI as a child process and exchanges chat input and events through standard I/O. It also launches a native helper for desktop automation when that feature is used. Application settings and logs are written to the user's application data directory. Microsoft Store delivers updates to this package.
