Phase	Chức năng	Nội dung chính
4	Category Management	Thêm, sửa, xóa, lấy danh sách và chi tiết danh mục khóa học
5	Tag Management	Quản lý thẻ (tag), gắn tag vào khóa học
6	Instructor Management	Quản lý hồ sơ giảng viên, thông tin và trạng thái tài khoản
7	Course Discovery	Tìm kiếm, lọc, sắp xếp và phân trang khóa học công khai
8	Enrollment Management	Đăng ký khóa học, kiểm tra quyền truy cập khóa học
9	Cart & Wishlist	Thêm/xóa khóa học khỏi giỏ hàng và danh sách yêu thích
10	Order Management	Tạo đơn hàng, xem lịch sử đơn hàng, quản lý trạng thái đơn
11	Payment Management	Tích hợp thanh toán, xử lý kết quả thanh toán và hoàn tiền
12	Lesson Progress	Theo dõi tiến độ học, đánh dấu hoàn thành bài học
13	Learning Dashboard	Thống kê khóa học đã mua, tiến độ học tập
14	Lesson Q&A	Học viên đặt câu hỏi, giảng viên trả lời
15	Comment Management	Bình luận và phản hồi bình luận
16	Review Management	Đánh giá khóa học bằng sao và nhận xét
17	User Management	Admin quản lý người dùng, khóa và mở khóa tài khoản
18	Notification Management	Thông báo đơn hàng, thanh toán, bài học mới, tin nhắn
19	Conversation & Message	Nhắn tin giữa học viên và giảng viên
20	Call Session	Quản lý phiên gọi trực tuyến

## AI Service integration (Video Ingestion)
Configure the backend-to-AI-service connection:

```env
AI_SERVICE_URL=http://localhost:8000
AI_SERVICE_API_KEY=the_same_secret_as_ai_service
```

After a lesson has been saved with `videoProvider: "cloudinary"`, an authorized course owner/admin can request ingestion:
`POST /api/courses/:courseId/sections/:sectionId/lessons/:lessonId/ai/ingest`

The Backend authenticates the user and checks course ownership before calling the Python AI Service.

When publishing a course, the backend submits its Cloudinary lesson videos to AI Service and starts extraction in the background. The lesson stores `aiJobId` and `aiVideoPublicId`. Video download occurs before the publish response, so large courses can take time. YouTube and external videos are not processed. Publishing does not wait for extraction or moderation and does not imply that content has been reviewed.

The current AI background task runs in the service process and is not a durable queue: restarting the service can interrupt it. Inspect jobs via the AI Service `GET /api/v1/videos/jobs/{job_id}` with the service key. This integration does not yet provide restart recovery, concurrent-publish deduplication or an instructor status screen. Configure FFmpeg, FFprobe, Whisper and Tesseract before testing.

## Duong dan du an cua giang 
cd D:\CODE\Ngon_ngu_kich_ban\Bao_cao_cuoi_ki

## Kiểm duyệt tài liệu đính kèm

`POST /api/uploads/file` nhận tối đa 20 MB. Backend gửi tệp đến ClamD và chỉ tiếp tục khi trình quét xác nhận sạch. Nếu trình quét báo tệp có vấn đề, backend trả `422`. Nếu dịch vụ quét lỗi hoặc hết thời gian chờ, backend trả `503`.

Sau bước quét, AI Service dùng Gemini để kiểm tra PDF và TXT tối đa 10 MB. AI Service kiểm tra TXT UTF-8 tối đa 128 KiB. Các định dạng khác, tệp vượt giới hạn AI và kết quả chưa chắc chắn được ghi nhận để quản trị viên kiểm tra. Kết quả AI hiển thị trong bài học có tài liệu đính kèm. Quản trị viên quyết định duyệt nội dung bài học trước khi xuất bản. Tệp được tải lên Cloudinary sau khi đã quét mã độc và có kết quả bước kiểm tra nội dung. Kết quả được gắn với URL tệp do backend tạo. Link nhập trực tiếp và tài liệu cũ chưa có kết quả vẫn đi qua luồng duyệt thủ công.

Chạy ClamAV với cơ sở dữ liệu chữ ký cập nhật qua `freshclam`. Đặt ClamD trên mạng riêng có thể truy cập từ backend. Ví dụ cấu hình backend khi ClamD chạy cùng máy.

```env
CLAMD_HOST=127.0.0.1
CLAMD_PORT=3310
CLAMD_TIMEOUT_MS=30000
```

Trong `clamd.conf`, bật cổng TCP cho backend và đặt giới hạn quét phù hợp với dung lượng upload. Ví dụ dưới đây dành cho backend và ClamD chạy cùng máy. Nếu chạy trên hai máy hoặc container, dùng địa chỉ mạng riêng thay cho `127.0.0.1`. Bật cảnh báo khi tệp mã hóa hoặc vượt giới hạn phân tích.
Mở PowerShell bằng Run as administrator, vào thư mục gốc dự án rồi chạy lệnh bạn cần
# Bật
.\ai_services\storage\clamav\clamav.cmd start

# Tắt
.\ai_services\storage\clamav\clamav.cmd stop

# Xem trạng thái
.\ai_services\storage\clamav\clamav.cmd status

```conf
TCPSocket 3310
TCPAddr 127.0.0.1
StreamMaxLength 20M
MaxFileSize 20M
MaxScanSize 100M
AlertExceedsMax yes
AlertEncryptedArchive yes
AlertEncryptedDoc yes
```

Cấu hình `AI_SERVICE_URL` và `AI_SERVICE_API_KEY` như phần AI Service ở trên. Đặt `GEMINI_API_KEY` trong môi trường của AI Service để bật đánh giá nội dung tự động. [Tài liệu ClamAV](https://docs.clamav.net/manual/Usage/Scanning.html)


# Thiet lap graphifyy
winget install --id astral-sh.uv -e
uv tool install graphifyy
graphify extract . --code-only
graphify cluster-only . --no-label
Start-Process ".\graphify-out\graph.html"
