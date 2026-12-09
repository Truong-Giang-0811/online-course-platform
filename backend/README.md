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