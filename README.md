# Đêm Giáng Sinh Thất Lạc

Game phiêu lưu giải đố nhỏ chạy trên trình duyệt: mở là chơi, không cần cài đặt hay build.

## Cốt truyện

Đêm 24/12, một cơn bão tuyết bất chợt quét qua khu rừng, làm nghiêng chiếc xe trượt của ông già Noel và hất tung 44 hộp quà rơi vãi khắp nơi.

Phong — người duy nhất còn thức đêm ấy — nhận lời giúp ông gom đủ 44 hộp quà về dưới gốc cây thông trước khi trời sáng. Đổi lại, Phong chỉ xin một điều: một cơ hội để quay lại bên người ấy, được làm lại từ đầu và thương nhau kỹ hơn ngày xưa.

Hành trình đi qua 5 màn chơi, mỗi màn một thử thách mới: nhặt quà trên các bậc đá, đẩy thùng gỗ, mở cổng bằng công tắc, nương theo cột gió tuyết và băng qua những mặt hồ băng trơn trượt, dễ nứt vỡ. Xen giữa các màn là những lá thư ông già Noel gửi lại cho Phong, và đoạn kết là một câu hỏi nhỏ dành cho người chơi.

## Điều khiển

- `A` / `D` hoặc `←` / `→`: đi
- `Space`, `W` hoặc `↑`: nhảy
- `E`: tương tác, đi tiếp
- `R`: chơi lại màn

## Vài nét về code

- HTML5 Canvas + JavaScript thuần (ES modules), không thư viện ngoài, không `localStorage`, không tài nguyên mạng.
- `index.html` — khung trang, giao diện, phông chữ; `game.js` — vòng lặp, dựng hình, điều khiển, hội thoại; `physics.js` — vật lý va chạm dùng chung cho game và test; `levels.js` — 5 bản đồ kích thước 40×12 ô; `story.js` — toàn bộ lời kể, thư và câu kết; `assets/` — hình minh họa và hình nhân vật.
- Muốn sửa chữ, cốt truyện hay thay ảnh chỉ cần sửa `story.js` và thay tệp trong `assets/`, không phải đụng vào logic.
