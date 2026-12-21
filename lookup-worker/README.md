# Kho Phim — tìm thông tin phim trên Google và đối chiếu Motchill

## Trạng thái
- Frontend Kho Phim 2.7 dùng Worker HTTPS https://kho-phim-lookup.keniz1991.workers.dev/. Worker đã triển khai 21/12/2026; hai Secret và rate limiter cấu hình trong dashboard Cloudflare. Trình duyệt cần nhập mã truy cập Worker một lần. Wikipedia, Wikidata, TVmaze, JustWatch và bản đối chiếu Family Matters (mùa 1) vẫn hoạt động.
- Worker dùng Serper tìm Google tổng quát, FPT Play, Netflix, VieON, iQIYI/WeTV/Viki, TV360/K+/Disney+/Prime Video/YouTube và đối chiếu Motchill. Các nền tảng nhỏ hơn được gom nhóm theo domain để tiết kiệm lượt. Chỉ công nhận URL trang phim chính thức khớp chính xác tên hoặc bí danh, không tải video và không trả link Motchill. Kết quả phụ thuộc chỉ mục Google; trang Netflix quốc tế không tự chứng minh có tại VN. Khi tìm được một phim chính thức duy nhất nhưng thiếu dữ liệu, Worker dùng tên khác của phim để tra cứu thêm tối đa hai truy vấn.
- Chỉ giữ các trường có đủ căn cứ (tên/quốc gia/năm/số tập/nền tảng), không đoán nếu mâu thuẫn. Các nguồn phát hành ngoại quốc không phải xác nhận xem tại Việt Nam. JustWatch Việt Nam được dùng riêng.
- Một lần bấm nút tra cứu sau kích hoạt tốn 7 lượt Serper, tối đa 9 nếu cần đối chiếu tên khác. Tự tra cứu khi nhập tên chỉ dùng nguồn cũ để tiết kiệm hạn mức. Không kích hoạt thanh toán tự động; xem số dư trong tài khoản Serper.
- Không thêm khóa bí mật vào GitHub, không gửi bí mật qua chat. Chỉ nhập SECRET trực tiếp trong Cloudflare.

## Tiếp tục triển khai
1. Tạo tài khoản miễn phí Serper tại https://serper.dev/signup (nếu chưa có) và lấy API key trong dashboard.
2. Tạo Cloudflare Worker riêng tên kho-phim-lookup, dùng mã worker.mjs và cấu hình wrangler.toml. Không sửa Worker của ứng dụng khác.
3. Thêm 2 Secret trong Worker: SERPER_API_KEY (khóa Serper), LOOKUP_TOKEN (mã ngẫu nhiên riêng tối thiểu 32 ký tự, lưu an toàn). Thiết lập rate limiter nếu có (10 yêu cầu/phút/IP). Chỉ public endpoint HTTPS, không public token. 
4. Sau triển khai, đặt WEB_LOOKUP_ENDPOINT trong index.html thành URL HTTPS Worker đã được xác minh. Mục Kích hoạt tra cứu Google xuất hiện; nhập LOOKUP_TOKEN một lần trên iPhone, không nhập SERPER_API_KEY. Bấm Tra cứu thông tin phim. Mã này chỉ lưu trong localStorage thiết bị và không xuất cùng dữ liệu phim.
5. Kiểm tra Family Matters (Hàn Quốc, năm 2024): mùa 1 có 6 tập, phát hành gốc Coupang Play; nguồn xem ở Việt Nam chưa tự xác minh. Kiểm tra Vợ tôi là sát thủ / Sát thủ nội trợ / A Bona Fide Killer: kết quả chính thức FPT Play (14 tập theo trang chính thức), đối chiếu VieON và KBS World (Hàn Quốc, 2026); không lưu sẵn riêng phim này trong app. Kiểm tra phim khác không nằm trong bản đối chiếu tĩnh để bảo đảm API thật hoạt động; kiểm tra lỗi API, mã sai, và ảnh đã xóa vẫn trống.

## Kiểm thử
Kiểm tra cú pháp JS và bộ kiểm thử mô phỏng frontend/backend địa phương trước khi triển khai. Cần kiểm tra request live và kết quả thực tế; không ghi khóa API hay mã truy cập vào GitHub. 
