# Nông Sản Vĩnh Long – Dự án CĐ09

Website tĩnh phục vụ dự án Tin học 12 về nông nghiệp và nông sản đặc trưng tại ba khu vực lịch sử: Vĩnh Long cũ, Bến Tre cũ và Trà Vinh cũ.

## 1. Cấu trúc thư mục

```text
nong-san-vinh-long/
├── index.html
├── style.css
├── app.js
├── nongsan.json
└── README.md
```

## 2. Cách chạy trên máy tính

1. Giải nén thư mục dự án.
2. Mở **nguyên thư mục `nong-san-vinh-long`** bằng Visual Studio Code.
3. Cài tiện ích **Live Server** nếu máy chưa có.
4. Nhấp chuột phải vào `index.html` và chọn **Open with Live Server**.
5. Trình duyệt sẽ mở website qua địa chỉ dạng `http://127.0.0.1:5500/`.

**Không mở `index.html` bằng cách nhấp đúp để chạy `file://`.** Website tải `nongsan.json` bằng `fetch()`. Trình duyệt thường chặn việc đọc tệp JSON từ giao thức `file://`; cần dùng Live Server hoặc một máy chủ web tĩnh.

Khi đưa website lên hosting, hãy tải lên đầy đủ tất cả các tệp (`index.html`, `style.css`, `app.js`, `nongsan.json`) cùng nằm trong một thư mục. Không đổi tên tệp hoặc viết sai chữ hoa/chữ thường của đường dẫn.

## 3. Cách website nạp JSON

`app.js` tạo đường dẫn JSON dựa trên vị trí thật của chính tệp JavaScript:

```js
const DATA_URL = new URL('./nongsan.json', document.currentScript.src).href;
const response = await fetch(DATA_URL, { cache: 'no-store' });
const data = await response.json();
```

Cách này hoạt động khi dự án được đặt ở thư mục gốc hoặc trong một thư mục con trên hosting, miễn là giữ nguyên cấu trúc thư mục. Nếu dữ liệu không tải được, trang sẽ hiển thị thông báo và nút thử tải lại thay vì để phần danh mục đứng mãi ở trạng thái tải.

## 4. Chức năng

- Trang chủ, giới thiệu và phân vùng ba khu vực lịch sử.
- Danh mục 15 bản ghi nông sản; tìm kiếm có hỗ trợ tiếng Việt không dấu, lọc khu vực/loại sản phẩm, sắp xếp và đặt lại bộ lọc.
- Hộp thoại xem thông tin chi tiết của từng nông sản.
- Danh sách yêu thích, lưu bằng `localStorage`.
- Bản đồ gồm 7 địa bàn tham khảo; chọn địa điểm để xem bản đồ nhúng và mở chỉ đường trên Google Maps.
- Lịch mùa vụ tham khảo. Chỉ lọc theo tháng khi dữ liệu có tháng dương lịch được ghi rõ.
- Biểu đồ thống kê. Chỉ vẽ các số liệu có giá trị, cùng đơn vị/kỳ được chọn; cho phép nhập số liệu mới kèm URL nguồn.
- Công cụ tính sản lượng và doanh thu giả định; tự quy đổi tấn sang kg khi giá được nhập theo đồng/kg.
- Biểu mẫu góp ý lưu cục bộ trên trình duyệt, không gửi đến máy chủ.
- Giao diện co giãn cho máy tính, máy tính bảng và điện thoại.

## 5. Lưu ý về độ xác thực dữ liệu

Tệp `nongsan.json` có đủ 15 mục để website hoạt động. Các mô tả được đặt ở mức khái quát để làm khung khảo sát. Trường sản lượng, giá và nguồn trực tiếp chưa được điền nếu chưa có căn cứ kiểm chứng. Lịch mùa vụ và biểu đồ mặc định sẽ hiển thị thông báo chưa có dữ liệu xác thực thay vì tự tạo con số hoặc tháng.

Bản README trước đó có nhắc đến hai số liệu lúa trong báo cáo tháng 5/2025, nhưng tệp dữ liệu gốc chứa các giá trị cụ thể không được cung cấp trong các tệp hiện có. Vì vậy, bản dựng này không tự chèn hai con số chưa thể đối chiếu. Nhóm có thể bổ sung chúng trong `statistics` của JSON hoặc nhập qua biểu mẫu khi đã có nguồn trực tiếp.

Bảy điểm trên bản đồ là địa bàn tham khảo để tra cứu, không phải tọa độ của một vườn, ruộng hay ao nuôi cụ thể. Bản đồ nền do Google Maps cung cấp.

## 6. Dữ liệu người dùng được lưu ở đâu?

Yêu thích, số liệu do người dùng nhập và góp ý mô phỏng được lưu trong `localStorage` của trình duyệt đang sử dụng. Dữ liệu này không tự đồng bộ sang máy tính hoặc trình duyệt khác và có thể mất khi người dùng xóa dữ liệu trang web.

---

**Dự án Tin học 12 · CĐ09 · Nông nghiệp và nông sản đặc trưng**
