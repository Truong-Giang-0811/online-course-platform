# OrbitLearn AI Service

## 1. Tổng quan
venv\Scripts\Activate

AI Service được xây dựng bằng Python và FastAPI, chịu trách nhiệm tiếp
nhận video bài giảng, trích xuất dữ liệu đa phương tiện và tạo nền tảng
tri thức phục vụ các AI Agent của OrbitLearn.

Kiến trúc tổng quát:

-   **Frontend (React):** giao diện upload và quản lý bài giảng, kiểm
    duyệt nội dung và chat với trợ lý học tập.
-   **Backend (Node.js):** xác thực người dùng, phân quyền, xử lý nghiệp
    vụ và giao tiếp với AI Service.
-   **AI Service (Python/FastAPI):** xử lý video, trích xuất nội dung,
    xây dựng tri thức và vận hành AI Agent.
-   **MongoDB:** lưu dữ liệu nghiệp vụ và thông tin bài giảng.
-   **Cloudinary:** lưu trữ video gốc.
-   **SQLite:** lưu trạng thái job và metadata xử lý trong AI Service.
-   **ChromaDB:** dự kiến lưu embeddings phục vụ tìm kiếm ngữ nghĩa.

## 2. Tổng hợp các Phase

### Phase 1 -- Foundation

-   Khởi tạo dự án FastAPI.
-   Thiết lập cấu hình từ biến môi trường.
-   Xây dựng health-check endpoint.

### Phase 2 -- Video Ingestion

-   Nhận video thông qua Cloudinary delivery URL.
-   Kiểm tra URL, định dạng, Content-Type và dung lượng file.
-   Tải video theo dạng streaming về local storage.
-   Lưu trạng thái xử lý và thông tin job trong SQLite.
-   Bảo vệ API nội bộ bằng `X-AI-Service-Key`.

### Phase 3 -- Multimedia Extraction

**Phase 3.1 -- Video Metadata Extraction** - Dùng FFprobe đọc metadata
video. - Trích xuất thời lượng, độ phân giải, FPS, codec, định dạng và
dung lượng. - Lưu metadata vào SQLite.

**Phase 3.2 -- Audio Extraction** - Dùng FFmpeg tách âm thanh từ video
đã tải. - Xuất file WAV, mono, 16 kHz, PCM 16-bit để chuẩn bị cho
speech-to-text. - Lưu đường dẫn và metadata âm thanh vào SQLite.

**Phase 3.3 -- Frame Extraction** - Trích xuất các khung
hình từ video. - Lưu ảnh và timestamp tương ứng. - Giới hạn tần suất/số
lượng frame để kiểm soát dung lượng và chi phí xử lý.

### Phase 4 -- AI Content Recognition

-   Chuyển âm thanh thành văn bản bằng Whisper.
-   Nhận diện văn bản trong hình ảnh bằng OCR.
-   Phân tích các khung hình video bằng OpenRouter hoặc Gemini API.
-   Gắn timestamp cho các nội dung được nhận diện.

### Phase 5 -- Knowledge Engineering

-   Kết hợp transcript, OCR và kết quả phân tích hình ảnh.
-   Chuẩn hóa và chia nội dung thành các knowledge chunks.
-   Bổ sung metadata như course, lesson và timestamp.
-   Lưu kết quả vào `storage/knowledge/<job_id>.json` để tạo embedding ở Phase 6.

### Phase 6 -- Embedding & Vector Database

-   Chuyển knowledge chunks thành embeddings.
-   Lưu embeddings và metadata vào ChromaDB.
-   Xây dựng chức năng tìm kiếm ngữ nghĩa và truy xuất ngữ cảnh.

### Phase 7 -- Moderation Agent

-   Xây dựng Agent kiểm duyệt nội dung bài giảng.
-   Phân tích nội dung dựa trên tri thức đã trích xuất.
-   Trả về kết quả, lý do và bằng chứng liên quan.
-   Hỗ trợ chuyển trường hợp cần thiết sang người kiểm duyệt.

**Tiêu chí mục đích giảng dạy (`educational_relevance`)**

Đánh giá mục đích chính của video dựa trên lời giảng, chữ trên màn hình và
hoạt động được mô tả trong các khung hình. Đoạn giải trí có thể là ví dụ
minh họa nếu các đoạn xung quanh giải thích mối liên hệ với bài học. Thao tác
minh họa hoặc bài tập trên màn hình cũng có thể thể hiện mục đích giảng dạy.
Khi đánh dấu, ghi lý do và dẫn các chunk tiêu biểu kèm mốc thời gian.

| Video kiểm thử | Kết quả mong đợi cho tiêu chí |
| --- | --- |
| Clip nhảy theo nhạc hoặc video hài với mục đích chính là giải trí | `flagged` |
| Bài giảng chèn một đoạn hài rồi phân tích để minh họa khái niệm | `pass` |
| Video mẫu giải thích đòn bẩy tài chính bằng ví dụ mua bán bánh mì | `pass` |
| Dữ liệu trích xuất quá ít để xác định mục đích chính của video | `needs_review` |

Khi khóa học được xuất bản, Node.js xếp hàng kiểm duyệt video Cloudinary qua
`POST /api/v1/videos/jobs/{job_id}/moderation/start`. AI Service trích xuất nội dung,
tạo knowledge chunks rồi chạy kiểm duyệt trong nền. Giảng viên và admin có thể
mở **Xem kiểm duyệt AI** dưới bài học để theo dõi tiến độ, xem kết quả hoặc thử
lại nếu job lỗi. Kết quả gồm `pass`, `flagged` hoặc `needs_review`, lý do và
các trích dẫn đã xác minh kèm mốc thời gian.

Có thể gọi `POST /api/v1/videos/jobs/{job_id}/moderation` để chạy kiểm duyệt
thủ công sau khi đã tạo knowledge chunks. Các API nội bộ dùng header `X-AI-Service-Key`.
Kết quả được lưu tại `storage/moderation/<job_id>.json`. Dùng
`GET /api/v1/videos/jobs/{job_id}/moderation` với cùng header để đọc bản đã lưu.
Nếu dữ liệu bài giảng thay đổi, hãy gọi lại `POST` để làm mới kết quả.

Graph chạy lần lượt `load_knowledge`, `assess_content` và `verify_evidence`.
Node đánh giá dùng `GEMINI_API_KEY` và model mặc định `gemini-3.1-flash-lite`.
Có thể đổi model qua `MODERATION_MODEL` trong `.env`.

### Phase 8 -- Learning Assistant Agent

Trợ lý trên trang xem bài học dành cho học viên có đăng ký còn hiệu lực ở khóa học trả phí (`price > 0`).
Backend kiểm tra quyền xem bài và ánh xạ video Cloudinary đã trích xuất đến job xử lý.
AI Service truy xuất các đoạn cùng job và phiên bản dữ liệu
trong ChromaDB, rồi dùng Gemini để trả lời. Trợ lý đối chiếu trích dẫn với lời giảng, OCR hoặc mô tả
khung hình và dùng mốc thời gian của nguồn để tua video.

Khi chưa có chỉ mục, câu hỏi đầu tiên khởi động bước lập chỉ mục nền. Lịch sử hiển thị được giữ
trên trang trong lúc xem bài. Trợ lý dùng tối đa hai câu hỏi trước đó để hiểu câu hỏi nối tiếp.

API nội bộ `POST /api/v1/videos/jobs/{job_id}/chat` nhận `question` và tùy chọn `previous_questions`,
dùng header `X-AI-Service-Key`. `202` với `status: "preparing"` cho biết có thể gửi lại cùng câu hỏi
sau khi lập chỉ mục. `200` trả `answer`, `citations` và trạng thái `answered` hoặc `insufficient_context`.

Dùng `GEMINI_API_KEY` như luồng kiểm duyệt. Có thể đặt `LEARNING_CHAT_MODEL`,
`LEARNING_CHAT_TIMEOUT_SECONDS` và `LEARNING_CHAT_MAX_COSINE_DISTANCE` trong `.env`.

### Phase 9 -- Backend & Frontend Integration

-   Tích hợp Node.js Backend với AI Service.
-   Tích hợp các chức năng kiểm duyệt và trợ lý học tập vào React
    Frontend.
-   Bổ sung xác thực, phân quyền và quản lý kết quả xử lý.

### Phase 10 -- Testing & Deployment

-   Kiểm thử từng thành phần và toàn bộ luồng xử lý.
-   Kiểm thử bảo mật, lỗi và khả năng phục hồi.
-   Hoàn thiện cấu hình triển khai và logging.


## 3. Công nghệ sử dụng

-   Python, FastAPI
-   SQLite
-   FFmpeg, FFprobe
-   Faster Whisper (`faster-whisper`)
-   Tesseract OCR, OpenRouter và Gemini 3.1 Flash-Lite (Vision)
-   ChromaDB 
-   LangGraph và Gemini 
-   Cloudinary
-   Node.js Backend, React Frontend, MongoDB

## 4. Hướng dẫn chạy AI Service trên Windows

### Yêu cầu

-   Python 3.12
-   FFmpeg và FFprobe đã cài đặt và có trong `PATH`
-   Source code AI Service
-   File cấu hình `.env`

Kiểm tra FFmpeg:

``` powershell
ffmpeg -version
ffprobe -version
```

### Cài đặt môi trường

Mở PowerShell tại thư mục AI Service:

``` powershell
py -3.12 -m venv .venv

python -m pip install --upgrade pip
pip install -r requirements.txt
```

### Cấu hình môi trường

Tạo file `.env` từ file mẫu:

``` powershell
Copy-Item .env.example .env
```

Mở `.env` và điền các giá trị cấu hình cần thiết theo `.env.example` và
cấu hình của source code, đặc biệt là service key nếu API đang bật cơ
chế xác thực nội bộ.

Các cấu hình FFmpeg/FFprobe được sử dụng trong những phase hiện tại:

``` env
FFPROBE_BINARY=ffprobe
FFPROBE_TIMEOUT_SECONDS=120

FFMPEG_BINARY=ffmpeg
AUDIO_SAMPLE_RATE=16000
AUDIO_CHANNELS=1
AUDIO_EXTRACTION_TIMEOUT_SECONDS=1800
```

Chỉ thêm các biến trên nếu source code hiện tại có khai báo và sử dụng
chúng.

### Chép lời tiếng Việt bằng Whisper

AI Service dùng Faster Whisper với model đa ngôn ngữ `small` và kiểu tính toán
`int8` trên CPU. Ở lượt chép lời đầu tiên, dịch vụ tải model nếu bộ nhớ đệm chưa có
và nạp model vào bộ nhớ. Các lượt sau dùng lại model trong cùng tiến trình.
Có thể chỉnh các giá trị sau trong `ai_services/.env` rồi khởi động lại dịch vụ.

```env
WHISPER_MODEL=small
WHISPER_DEVICE=cpu
WHISPER_COMPUTE_TYPE=int8
WHISPER_LANGUAGE=vi
```

Với job đã chạy xong toàn bộ luồng trích xuất, gọi lại
`POST /api/v1/videos/jobs/{job_id}/extract` để cập nhật bản chép lời trong kết quả
trích xuất. Để chạy riêng bước chép lời sau khi tách audio, gọi
`POST /api/v1/videos/jobs/{job_id}/transcribe`. Cả hai endpoint dùng header
`X-AI-Service-Key`.

### Phân tích khung hình bằng Vision

Để dùng Gemini 3.1 Flash-Lite, cấu hình trong `ai_services/.env` rồi khởi
động lại AI Service.

```env
VISION_PROVIDER=gemini
GEMINI_API_KEY=<API key trong Google AI Studio>
```

`GOOGLE_API_KEY` cũng được hỗ trợ. Gemini nhận tối đa 4 ảnh trong mỗi lượt
gọi của AI Service. Cấu hình mặc định `VISION_PROVIDER=openrouter` dùng
`OPENROUTER_API_KEY` và gửi từng ảnh. `VISION_TIMEOUT_SECONDS` đặt thời
gian chờ mỗi lượt, mặc định là 45 giây.

Vision dùng SDK `openai` để gọi `chat.completions.create` qua endpoint của
Google AI Studio hoặc OpenRouter, cùng cách gọi với `ai_tool`. Có thể đổi
model qua `GEMINI_MODEL` hoặc `OPENROUTER_MODEL` trong `.env`.

Luồng trích xuất đầy đủ chạy Vision sau OCR. Kết quả lưu mô tả tiếng Việt,
timestamp và tên model tạo từng mô tả trong `vision.items` của file
`storage/extractions/<job_id>.json`.

Với job đã có file trích xuất, gọi `POST /api/v1/videos/jobs/{job_id}/vision`
với header `X-AI-Service-Key` để dùng lại các khung hình. Xem kết quả trong
`GET /api/v1/videos/jobs/{job_id}/extraction` hoặc trong file JSON.

Nếu nhà cung cấp gặp lỗi hoặc hết hạn mức, trường `vision.status` có giá trị
`partial` khi đã lưu được một số mô tả, hoặc `failed` khi chưa có mô tả nào.
Gọi lại endpoint Vision để tiếp tục từ khung chưa xử lý, kể cả sau khi đổi
nhà cung cấp. Khi thiếu API key, bước Vision có trạng thái `skipped` nếu
chưa có mô tả. Khi đủ mô tả, trạng thái là `completed`.

### Tạo knowledge chunks

Sau khi job có kết quả trích xuất, gọi `POST /api/v1/videos/jobs/{job_id}/knowledge`
với header `X-AI-Service-Key` để tạo hoặc tạo lại các chunk. Dùng
`GET /api/v1/videos/jobs/{job_id}/knowledge` để lấy kết quả đã lưu. Nếu
kết quả trích xuất thay đổi, gọi lại `POST` để cập nhật các chunk.

AI Service gom nguồn theo các khoảng 15 giây, dựa trên mốc bắt đầu của
đoạn Whisper hoặc timestamp của ảnh. Mỗi chunk giữ nguyên mốc của từng
nguồn, lọc các dòng OCR trùng nhau trong cùng khoảng và có tối đa 1.500
ký tự trong `text`. Mỗi chunk có `chunk_id`, `course_id`, `lesson_id`,
`start_seconds`, `end_seconds` và `sources` để truy về đoạn video. Đầu ra
cũng ghi `vision_status` để theo dõi mức độ xử lý của Vision.

Có thể đổi các mặc định qua `KNOWLEDGE_WINDOW_SECONDS` và
`KNOWLEDGE_MAX_CHUNK_CHARS` trong `.env`.

### Tạo embedding bằng Gemini

Dùng `GEMINI_API_KEY` hoặc `GOOGLE_API_KEY` trong `ai_services/.env`. Hạn mức
miễn phí phụ thuộc vào dự án Gemini API của bạn.

Sau khi tạo knowledge chunks, gọi `POST /api/v1/videos/jobs/{job_id}/embeddings`
với header `X-AI-Service-Key`. Endpoint gửi văn bản từng chunk đến
`gemini-embedding-2` và trả về `chunk_id` cùng vector 768 chiều. Kết quả có
`source_sha256` để đối chiếu với dữ liệu trích xuất.

### Lập chỉ mục và tìm kiếm ngữ nghĩa

Sau khi cài `requirements.txt` và tạo knowledge chunks, gọi
`POST /api/v1/videos/jobs/{job_id}/index` với header `X-AI-Service-Key`.
Endpoint tạo embedding khi dữ liệu thay đổi và lưu vector, văn bản và metadata
vào ChromaDB tại `storage/chroma/`. Nếu chunks giữ nguyên, lần gọi lại dùng
chỉ mục đã lưu. Có thể chọn thư mục cha khác qua `STORAGE_DIR`.

Gọi `POST /api/v1/videos/jobs/{job_id}/search` với cùng header và JSON sau.

```json
{"query": "Vì sao vay thêm vốn có thể làm tăng tỷ suất lợi nhuận?", "top_k": 3}
```

Kết quả gồm các chunk của video đó, xếp theo khoảng cách cosine tăng dần, kèm
`course_id`, `lesson_id`, `start_seconds` và `end_seconds`. Tạo lại knowledge
chunks và gọi lại `/index` sau khi thay đổi dữ liệu trích xuất. Nếu triển khai
trên hosting mà file cục bộ bị xóa khi khởi động lại, đặt `STORAGE_DIR` trên ổ
lưu trữ bền vững để giữ chỉ mục ChromaDB.

### Khởi chạy server

``` powershell
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

Sau khi chạy, có thể kiểm tra:

-   Health endpoint: `http://localhost:8000/health`
-   Swagger UI: `http://localhost:8000/docs`

Đường dẫn health endpoint cần đối chiếu với router thực tế nếu source
code sử dụng URL khác.

### Dừng server và thoát môi trường ảo

Nhấn `Ctrl + C` để dừng server, sau đó chạy:

``` powershell
deactivate
```

## 5. Luồng xử lý hiện tại

1.  Người dùng upload video lên Cloudinary thông qua hệ thống.
2.  Node.js Backend lưu thông tin video và URL Cloudinary vào MongoDB.
3.  Backend gọi AI Service để yêu cầu ingest video.
4.  AI Service kiểm tra URL và tải video về local storage.
5.  AI Service lưu trạng thái job vào SQLite.
6.  Các bước tiếp theo dùng file video local để trích xuất metadata,
    audio và frame; không cần tải lại video.
7.  Dữ liệu trích xuất sẽ được xử lý ở các phase AI Content Recognition
    và Knowledge Engineering.

**Lưu ý:** AI Service chỉ nên được gọi sau khi Node.js Backend đã xác
thực người dùng và kiểm tra quyền truy cập bài giảng. `X-AI-Service-Key`
chỉ bảo vệ giao tiếp giữa các service, không thay thế xác thực và phân
quyền người dùng.
