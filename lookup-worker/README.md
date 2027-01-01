# Kho Phim — tìm thông tin phim trên Google và đối chiếu Motchill

## Trạng thái
- Frontend Kho Phim 2.9 dùng Worker HTTPS https://kho-phim-lookup.keniz1991.workers.dev/. Nút tra cứu tự kết nối Google, không cần nhập mã hay đăng nhập. Khóa SERPER_API_KEY chỉ lưu ở Cloudflare. Các bản app cũ vẫn có thể dùng LOOKUP_TOKEN hoặc LOOKUP_TOKEN_V28. Dữ liệu phim trên thiết bị không thay đổi.
- Worker dùng Serper tìm Google tổng quát, FPT Play, Netflix, VieON, iQIYI/WeTV/Viki, TV360/K+/Disney+/Prime Video/YouTube và đối chiếu Motchill. Các nền tảng nhỏ hơn được gom nhóm theo domain để tiết kiệm lượt. Chỉ công nhận URL trang phim chính thức khớp chính xác tên hoặc bí danh, không tải video và không trả link Motchill. Kết quả phụ thuộc chỉ mục Google; trang Netflix quốc tế không tự chứng minh có tại VN. Khi tìm được một phim chính thức duy nhất nhưng thiếu dữ liệu, Worker dùng tên khác của phim để tra cứu thêm tối đa hai truy vấn.
- Ưu tiên tên Việt không dấu/có dấu, bỏ tiền tố Xem/Watch và hậu tố thương hiệu trên trang chính thức; đối chiếu cùng Netflix title ID giữa ngôn ngữ và đọc metadata cấu trúc trang chính thức nếu truy cập được. JustWatch thử cả vi/en; nguồn chính thức được hiển thị sớm, loại các kết quả tên không khớp. Chỉ giữ các trường có đủ căn cứ (tên/quốc gia/năm/số tập/nền tảng), không đoán nếu mâu thuẫn. Các nguồn phát hành ngoại quốc không phải xác nhận xem tại Việt Nam. JustWatch Việt Nam được dùng riêng.
- Một lần bấm nút tra cứu tốn 7 lượt Serper, tối đa 9 nếu cần đối chiếu tên khác. Chỉ tìm Google khi bấm nút, không tìm lúc gõ tên; chặn bấm lặp khi đang tìm, lưu đệm kết quả đủ nguồn/không rỗng trong 6 giờ tại từng vùng Cloudflare. LOOKUP_LIMITER là bắt buộc, giới hạn 10 yêu cầu/phút/IP và 10 truy vấn mới/phút cho nhóm dùng chung tại mỗi vùng. Giới hạn theo vùng không phải hạn mức cứng toàn cầu; endpoint công khai có thể bị lạm dụng. Không bật thanh toán tự động; theo dõi số dư Serper.
- Không thêm khóa bí mật vào GitHub, không gửi bí mật qua chat. Chỉ nhập SECRET trực tiếp trong Cloudflare.

## Tiếp tục triển khai
1. Tạo tài khoản miễn phí Serper tại https://serper.dev/signup (nếu chưa có) và lấy API key trong dashboard.
2. Tạo Cloudflare Worker riêng tên kho-phim-lookup, dùng mã worker.mjs và cấu hình wrangler.toml. Không sửa Worker của ứng dụng khác.
3. Thêm Secret SERPER_API_KEY; bảo toàn LOOKUP_TOKEN và LOOKUP_TOKEN_V28 nếu đang có để các bản cũ hoạt động. Binding LOOKUP_LIMITER phải hoạt động theo cấu hình wrangler.toml, thiếu binding sẽ từ chối tra cứu Google.
4. Sau triển khai, đặt WEB_LOOKUP_ENDPOINT trong index.html thành URL HTTPS Worker đã xác minh. Bấm Tra cứu thông tin phim trực tiếp; không nhập mã. Kiểm tra giới hạn 429, lỗi binding 503 và từ chối Origin không được phép.
5. Kiểm tra Family Matters (Hàn Quốc, năm 2024): mùa 1 có 6 tập, phát hành gốc Coupang Play; nguồn xem ở Việt Nam chưa tự xác minh. Kiểm tra Vợ tôi là sát thủ / Sát thủ nội trợ / A Bona Fide Killer: kết quả chính thức FPT Play (14 tập theo trang chính thức), đối chiếu VieON và KBS World (Hàn Quốc, 2026); không lưu sẵn riêng phim này trong app. Kiểm tra phim khác không nằm trong bản đối chiếu tĩnh để bảo đảm API thật hoạt động; kiểm tra lỗi API, giới hạn tra cứu, và ảnh đã xóa vẫn trống.

## Kiểm thử
Kiểm tra cú pháp JS và bộ kiểm thử mô phỏng frontend/backend địa phương trước khi triển khai. Cần kiểm tra request live và kết quả thực tế; không ghi khóa API hay mã truy cập vào GitHub. 

## Firecrawl dự phòng — đề xuất 02/01/2027

Mặc định TẮT. Bổ sung tối đa một truy vấn Firecrawl v2 khi bấm tra cứu phim mà các kết quả Serper/trang phim thiếu thông tin hoặc ảnh poster không tìm được. Giữ nguyên TVmaze, nguồn Google, quy tắc khớp tên/năm/quốc gia và danh sách domain ảnh. Không dùng ảnh hoặc link phim không khớp, không lấy video, không coi kết quả quốc tế là xác minh nơi xem tại Việt Nam. Chỉ gửi tựa phim, năm/quốc gia công khai hoặc truy vấn poster, không gửi danh sách phim. Không chạy Firecrawl cho công việc điền poster nền (frontend hiện tại chỉ gọi server poster khi yêu cầu Google).

Kiểm thử: `node lookup-worker/test-firecrawl.mjs` (mock, không gọi API thật).
Chỉ kích hoạt sau khi xác minh tài khoản Firecrawl API có hạn mức miễn phí và không tự nạp/vượt gói: thêm secret `FIRECRAWL_API_KEY` trong Worker **kho-phim-lookup**, sau đó đặt `FIRECRAWL_ENABLED=1`. Không lấy token OAuth ChatGPT, không chép secret vào mã nguồn. Binding `FIRECRAWL_LIMITER` giới hạn 2 lần/phút từng vùng, không phải hạn mức toàn cầu; không bật nếu không bảo đảm chi phí bằng 0. Request bổ sung tối đa 2,8 giây và nằm trong deadline Worker hiện có. Lỗi Firecrawl giữ nguyên kết quả hiện tại; không retry. Tài liệu API: https://docs.firecrawl.dev/api-reference/endpoint/search.
